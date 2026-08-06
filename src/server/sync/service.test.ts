import { beforeEach, describe, expect, it, vi } from "vitest";

const repository = vi.hoisted(() => ({
  claimNextPendingItemGroup: vi.fn(),
  clearStaleSyncStepLock: vi.fn(),
  completeSyncRunItemGroup: vi.fn(),
  createSyncRun: vi.fn(),
  createSyncRunItems: vi.fn(),
  failSyncRun: vi.fn(),
  findActiveSyncRun: vi.fn(),
  findLastCompletedSyncRun: vi.fn(),
  findSyncRunByIdempotencyKey: vi.fn(),
  getCatalogItemsByIds: vi.fn(),
  getExchangeRateByDate: vi.fn(),
  getLastSyncedValues: vi.fn(),
  getSyncProgress: vi.fn(),
  getSyncRun: vi.fn(),
  listCatalogItems: vi.fn(),
  markRunRequestAttempt: vi.fn(),
  markStaleProcessingItems: vi.fn(),
  reconcileSyncRun: vi.fn(),
  releaseSyncStepLock: vi.fn(),
  tryAcquireSyncStepLock: vi.fn(),
}));

vi.mock("../supabase/repositories", () => repository);

import { LoyverseApiError, type LoyverseGateway } from "../loyverse/client";
import { beginCatalogSync, processNextCatalogSyncStep } from "./service";

function catalogItem(id: string, usdCost: string | null, usdPrice: string | null) {
  return {
    id,
    loyverseItemId: `remote-${id}`,
    loyverseVariantId: `variant-${id}`,
    productName: `Product ${id}`,
    variantName: null,
    usdCost,
    usdPrice,
    markupPercent: null,
    categoryMarkupLocked: false,
    loyverseMetadata: {
      id: `remote-${id}`,
      item_name: `Product ${id}`,
      variants: [{ id: `variant-${id}`, cost: 1, default_price: 2 }],
    },
    updatedAt: "2026-08-06T00:00:00.000Z",
  };
}

describe("beginCatalogSync", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    repository.findSyncRunByIdempotencyKey.mockResolvedValue(null);
    repository.findActiveSyncRun.mockResolvedValue(null);
    repository.getExchangeRateByDate.mockResolvedValue({
      id: "rate-test",
      rateDate: "2026-08-06",
      usdToVes: "40.000000",
      source: "test",
      notes: null,
      updatedAt: "2026-08-06T00:00:00.000Z",
    });
    repository.createSyncRun.mockResolvedValue({
      id: "run-test",
      idempotencyKey: "00000000-0000-4000-8000-000000000201",
      status: "running",
      rateDate: "2026-08-06",
      rateSnapshot: "40.000000",
      totalItems: 0,
      readyItems: 0,
      succeededItems: 0,
      failedItems: 0,
      skippedItems: 0,
      lastRequestAt: null,
      createdAt: "2026-08-06T00:00:00.000Z",
    });
    repository.createSyncRunItems.mockResolvedValue(undefined);
    repository.getSyncProgress.mockResolvedValue({
      runId: "run-test",
      status: "running",
      totalItems: 0,
      readyItems: 0,
      processedReadyItems: 0,
      succeededItems: 0,
      failedItems: 0,
      skippedItems: 0,
      outcomes: [],
    });
  });

  it("creates work only for the one new variant in a previously synced catalog", async () => {
    repository.listCatalogItems.mockResolvedValue([
      catalogItem("local-1", "1.00", "2.00"),
      catalogItem("local-2", "3.00", "4.00"),
      catalogItem("local-new", "5.00", "6.00"),
    ]);
    repository.getLastSyncedValues.mockResolvedValue(
      new Map([
        ["local-1", { usdCost: "1.00", usdPrice: "2.00" }],
        ["local-2", { usdCost: "3.00", usdPrice: "4.00" }],
      ]),
    );
    repository.findLastCompletedSyncRun.mockResolvedValue({ rateSnapshot: "40.000000" });

    await beginCatalogSync({
      rateDate: "2026-08-06",
      idempotencyKey: "00000000-0000-4000-8000-000000000201",
    });

    expect(repository.createSyncRun).toHaveBeenCalledWith(
      expect.objectContaining({ totalItems: 1, readyItems: 1, skippedItems: 0 }),
    );
    expect(repository.createSyncRunItems).toHaveBeenCalledWith([
      expect.objectContaining({ catalogItemId: "local-new", outcome: "pending" }),
    ]);
  });

  it("selects all syncable variants on the first run and retries missing successes", async () => {
    repository.listCatalogItems.mockResolvedValue([
      catalogItem("local-1", "1.00", "2.00"),
      catalogItem("local-2", "3.00", "4.00"),
      catalogItem("local-incomplete", null, "8.00"),
    ]);
    repository.getLastSyncedValues.mockResolvedValue(new Map());
    repository.findLastCompletedSyncRun.mockResolvedValue(null);

    await beginCatalogSync({
      rateDate: "2026-08-06",
      idempotencyKey: "00000000-0000-4000-8000-000000000202",
    });

    expect(repository.createSyncRun).toHaveBeenCalledWith(
      expect.objectContaining({ totalItems: 2, readyItems: 2, skippedItems: 0 }),
    );
    expect(repository.createSyncRunItems.mock.calls[0]?.[0]).toHaveLength(2);
  });

  it("reselects unchanged USD values when the exchange rate changed", async () => {
    repository.listCatalogItems.mockResolvedValue([catalogItem("local-1", "1.00", "2.00")]);
    repository.getLastSyncedValues.mockResolvedValue(
      new Map([["local-1", { usdCost: "1.00", usdPrice: "2.00" }]]),
    );
    repository.findLastCompletedSyncRun.mockResolvedValue({ rateSnapshot: "39.000000" });

    await beginCatalogSync({
      rateDate: "2026-08-06",
      idempotencyKey: "00000000-0000-4000-8000-000000000203",
    });

    expect(repository.createSyncRun).toHaveBeenCalledWith(
      expect.objectContaining({ totalItems: 1, readyItems: 1, skippedItems: 0 }),
    );
  });
});

describe("processNextCatalogSyncStep", () => {
  it("does not publish stale metadata when the fresh item cannot be loaded", async () => {
    repository.clearStaleSyncStepLock.mockResolvedValue(undefined);
    repository.tryAcquireSyncStepLock.mockResolvedValue(true);
    repository.getSyncRun.mockResolvedValue({ status: "running", lastRequestAt: null });
    repository.markStaleProcessingItems.mockResolvedValue(undefined);
    repository.reconcileSyncRun
      .mockResolvedValueOnce({ status: "running" })
      .mockResolvedValueOnce({ status: "completed_with_errors" });
    repository.claimNextPendingItemGroup.mockResolvedValue([
      {
        id: "run-item-test",
        catalogItemId: "local-1",
        loyverseItemId: "remote-local-1",
        loyverseVariantId: "variant-local-1",
        vesCost: "40.00",
        vesPrice: "80.00",
      },
    ]);
    repository.getCatalogItemsByIds.mockResolvedValue([catalogItem("local-1", "1.00", "2.00")]);
    repository.completeSyncRunItemGroup.mockResolvedValue(undefined);
    repository.releaseSyncStepLock.mockResolvedValue(undefined);
    const updateItem = vi.fn();
    const gateway: LoyverseGateway = {
      listItemsPage: vi.fn(),
      listAllCategories: vi.fn(),
      getItem: vi.fn().mockRejectedValue(
        new LoyverseApiError({
          message: "No se pudo leer el producto actual de Loyverse.",
          status: 503,
          retryable: true,
        }),
      ),
      updateItem,
    };

    await processNextCatalogSyncStep("run-test", gateway);

    expect(updateItem).not.toHaveBeenCalled();
    expect(repository.completeSyncRunItemGroup).toHaveBeenCalledWith(
      expect.objectContaining({
        ids: ["run-item-test"],
        outcome: "failed",
        errorCode: "LOYVERSE_HTTP_503",
      }),
    );
    expect(repository.releaseSyncStepLock).toHaveBeenCalled();
  });
});
