import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  from: vi.fn(),
  rpc: vi.fn(),
  upsert: vi.fn(),
}));

vi.mock("./client", () => ({
  getSupabaseAdmin: () => ({ from: mocks.from, rpc: mocks.rpc }),
}));

import {
  applyCategoryMarkup,
  getLastSyncedValues,
  getLastSyncSummary,
  listCatalogItemViews,
  upsertImportedCatalogItems,
} from "./repositories";

describe("applyCategoryMarkup", () => {
  beforeEach(() => {
    mocks.from.mockReset();
    mocks.rpc.mockReset();
    mocks.upsert.mockReset();
    mocks.from.mockReturnValue({ upsert: mocks.upsert });
  });

  it("maps the authoritative batch result returned by the database", async () => {
    mocks.rpc.mockResolvedValue({
      data: {
        updated_items: [
          {
            id: "00000000-0000-4000-8000-000000000001",
            product_name: "Producto",
            variant_name: null,
            category: "Sin categoría",
            usd_cost: 80,
            usd_price: 160,
            markup_percent: 50,
            category_markup_locked: false,
            updated_at: "2026-08-02T00:00:00.000Z",
          },
        ],
        updated_count: 1,
        skipped_count: 2,
        skipped_locked_count: 1,
        skipped_without_cost_count: 1,
      },
      error: null,
    });

    await expect(
      applyCategoryMarkup({ category: "Sin categoría", markupPercent: 50 }),
    ).resolves.toEqual({
      updatedItems: [
        {
          id: "00000000-0000-4000-8000-000000000001",
          productName: "Producto",
          variantName: null,
          category: "Sin categoría",
          usdCost: "80.00",
          usdPrice: "160.00",
          markupPercent: 50,
          categoryMarkupLocked: false,
          updatedAt: "2026-08-02T00:00:00.000Z",
        },
      ],
      updatedCount: 1,
      skippedCount: 2,
      skippedLockedCount: 1,
      skippedWithoutCostCount: 1,
    });
    expect(mocks.rpc).toHaveBeenCalledWith("apply_category_markup", {
      p_category: "Sin categoría",
      p_markup_percent: 50,
    });
  });

  it("normalizes finite numeric catalog amounts and nulls invalid runtime shapes", async () => {
    const secondOrder = vi.fn().mockResolvedValue({
      data: [
        {
          category_markup_locked: false,
          created_at: "2026-08-03T00:00:00.000Z",
          id: "item-1",
          loyverse_item_id: "loyverse-item-1",
          loyverse_metadata: { category: "Chucherías" },
          loyverse_variant_id: "variant-1",
          markup_percent: 20,
          product_name: "Producto 1",
          updated_at: "2026-08-03T00:00:00.000Z",
          usd_cost: 80,
          usd_price: 100,
          variant_name: null,
        },
        {
          category_markup_locked: false,
          created_at: "2026-08-03T00:00:00.000Z",
          id: "item-2",
          loyverse_item_id: "loyverse-item-2",
          loyverse_metadata: { category: "Chucherías" },
          loyverse_variant_id: "variant-2",
          markup_percent: null,
          product_name: "Producto 2",
          updated_at: "2026-08-03T00:00:00.000Z",
          usd_cost: Number.POSITIVE_INFINITY,
          usd_price: { value: 100 },
          variant_name: null,
        },
      ],
      error: null,
    });
    const firstOrder = vi.fn().mockReturnValue({ order: secondOrder });
    const select = vi.fn().mockReturnValue({ order: firstOrder });
    mocks.from.mockReturnValue({ select });

    const views = await listCatalogItemViews();

    expect(views[0]).toMatchObject({ usdCost: "80.00", usdPrice: "100.00" });
    expect(views[1]).toMatchObject({ usdCost: null, usdPrice: null });
  });

  it("does not reset a category lock when reimporting an existing item", async () => {
    mocks.upsert.mockResolvedValue({ error: null });

    await upsertImportedCatalogItems([
      {
        loyverseItemId: "loyverse-item",
        loyverseVariantId: "loyverse-variant",
        productName: "Producto",
        variantName: null,
        loyverseMetadata: { category: "Bebidas" },
      },
    ]);

    expect(mocks.from).toHaveBeenCalledWith("catalog_items");
    expect(mocks.upsert).toHaveBeenCalledWith(
      [
        {
          loyverse_item_id: "loyverse-item",
          loyverse_variant_id: "loyverse-variant",
          product_name: "Producto",
          variant_name: null,
          loyverse_metadata: { category: "Bebidas" },
        },
      ],
      {
        onConflict: "loyverse_item_id,loyverse_variant_id",
        defaultToNull: false,
      },
    );
    expect(mocks.upsert.mock.calls[0]?.[0][0]).not.toHaveProperty("category_markup_locked");
  });

  it("reconciles all 11 accepted variants when the row cap initially exposes only 2", async () => {
    const acceptedRows = Array.from({ length: 11 }, (_, index) => ({
      catalog_item_id: `catalog-${index + 1}`,
      completed_at: `2026-08-06T00:00:${String(11 - index).padStart(2, "0")}.000Z`,
      id: `sync-item-${index + 1}`,
      sync_runs: { status: "completed" },
      usd_cost: index + 1,
      usd_price: index + 2,
    }));
    const range = vi.fn().mockImplementation((from: number) =>
      Promise.resolve({
        data: acceptedRows.slice(from, from + 2),
        error: null,
        count: acceptedRows.length,
      }),
    );
    const orderById = vi.fn().mockReturnValue({ range });
    const orderByCompletedAt = vi.fn().mockReturnValue({ order: orderById });
    const completedRunStatus = vi.fn().mockReturnValue({ order: orderByCompletedAt });
    const succeededOutcome = vi.fn().mockReturnValue({ in: completedRunStatus });
    const select = vi.fn().mockReturnValue({ eq: succeededOutcome });
    mocks.from.mockReturnValue({ select });

    const values = await getLastSyncedValues();

    expect(values).toHaveLength(11);
    expect(values.get("catalog-1")).toEqual({ usdCost: "1.00", usdPrice: "2.00" });
    expect(values.get("catalog-11")).toEqual({ usdCost: "11.00", usdPrice: "12.00" });
    expect(values.has("catalog-failed")).toBe(false);
    expect(range.mock.calls.map(([from, to]) => [from, to])).toEqual([
      [0, 999],
      [2, 1001],
      [4, 1003],
      [6, 1005],
      [8, 1007],
      [10, 1009],
    ]);
    expect(succeededOutcome).toHaveBeenCalledWith("outcome", "succeeded");
    expect(completedRunStatus).toHaveBeenCalledWith("sync_runs.status", [
      "completed",
      "completed_with_errors",
    ]);
    expect(orderByCompletedAt).toHaveBeenCalledWith("completed_at", {
      ascending: false,
      nullsFirst: false,
    });
    expect(orderById).toHaveBeenCalledWith("id", { ascending: false });
  });

  it("keeps only variants without a confirmed success pending", async () => {
    const acceptedRows = Array.from({ length: 11 }, (_, index) => ({
      catalog_item_id: `catalog-${index + 1}`,
      completed_at: `2026-08-06T00:00:${String(11 - index).padStart(2, "0")}.000Z`,
      id: `sync-item-${index + 1}`,
      sync_runs: { status: "completed" },
      usd_cost: index + 1,
      usd_price: index + 2,
    }));

    const lastRunMaybeSingle = vi.fn().mockResolvedValue({ data: null, error: null });
    const lastRunLimit = vi.fn().mockReturnValue({ maybeSingle: lastRunMaybeSingle });
    const lastRunOrder = vi.fn().mockReturnValue({ limit: lastRunLimit });
    const lastRunStatus = vi.fn().mockReturnValue({ order: lastRunOrder });
    const lastRunSelect = vi.fn().mockReturnValue({ in: lastRunStatus });

    const succeededIds = vi.fn().mockResolvedValue({
      data: acceptedRows.map((row) => ({ catalog_item_id: row.catalog_item_id })),
      error: null,
    });
    const succeededIdsSelect = vi.fn().mockReturnValue({ eq: succeededIds });

    const historyRange = vi.fn().mockResolvedValue({
      data: acceptedRows,
      error: null,
      count: acceptedRows.length,
    });
    const historyOrderById = vi.fn().mockReturnValue({ range: historyRange });
    const historyOrderByCompletedAt = vi.fn().mockReturnValue({ order: historyOrderById });
    const historyRunStatus = vi.fn().mockReturnValue({ order: historyOrderByCompletedAt });
    const historyOutcome = vi.fn().mockReturnValue({ in: historyRunStatus });
    const historySelect = vi.fn().mockReturnValue({ eq: historyOutcome });

    const catalogRows = [
      ...acceptedRows.map((row) => ({
        id: row.catalog_item_id,
        usd_cost: row.usd_cost,
        usd_price: row.usd_price,
      })),
      { id: "catalog-failed", usd_cost: 20, usd_price: 30 },
    ];
    const catalogSelect = vi.fn().mockResolvedValue({ data: catalogRows, error: null });

    mocks.from
      .mockReturnValueOnce({ select: lastRunSelect })
      .mockReturnValueOnce({ select: succeededIdsSelect })
      .mockReturnValueOnce({ select: historySelect })
      .mockReturnValueOnce({ select: catalogSelect });

    await expect(getLastSyncSummary()).resolves.toEqual({
      lastRunAt: null,
      lastRunRateSnapshot: null,
      publishedVariants: 11,
      pendingVariants: 1,
    });
  });

  it("identifies an undeployed category-markup RPC without blaming the margin", async () => {
    mocks.rpc.mockResolvedValue({
      data: null,
      error: { code: "PGRST202" },
    });

    await expect(
      applyCategoryMarkup({ category: "Bebidas", markupPercent: 50 }),
    ).rejects.toMatchObject({
      code: "configuration_error",
      message:
        "La operación de margen por categoría no está disponible en la base de datos. Aplique la migración pendiente e inténtelo nuevamente.",
    });
  });
});
