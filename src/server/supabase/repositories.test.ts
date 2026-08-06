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

  it("searches completed run history and normalizes runtime numeric amounts", async () => {
    const runsOrder = vi.fn().mockResolvedValue({
      data: [
        { id: "run-new", created_at: "2026-08-06T00:00:00.000Z" },
        { id: "run-old", created_at: "2026-08-01T00:00:00.000Z" },
      ],
      error: null,
    });
    const runsIn = vi.fn().mockReturnValue({ order: runsOrder });
    const runsSelect = vi.fn().mockReturnValue({ in: runsIn });
    const itemsEq = vi.fn().mockResolvedValue({
      data: [
        {
          catalog_item_id: "catalog-1",
          usd_cost: 1,
          usd_price: 2,
          sync_run_id: "run-new",
        },
      ],
      error: null,
    });
    const itemsIn = vi.fn().mockReturnValue({ eq: itemsEq });
    const itemsSelect = vi.fn().mockReturnValue({ in: itemsIn });
    mocks.from
      .mockReturnValueOnce({ select: runsSelect })
      .mockReturnValueOnce({ select: itemsSelect });

    await expect(getLastSyncedValues()).resolves.toEqual(
      new Map([["catalog-1", { usdCost: "1.00", usdPrice: "2.00" }]]),
    );
    expect(runsOrder).toHaveBeenCalledWith("created_at", { ascending: false });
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
