import { describe, expect, it } from "vitest";

import type { CatalogItemView, CategoryMarkupBatchResult } from "../shared/contracts";
import {
  clearCategoryMarkupSaveErrors,
  getCatalogCounts,
  getCategoryMarkupNoUpdateMessage,
  getCategoryMarkupPendingEditMessage,
  getSyncStatusMarker,
  mergeCategoryMarkupCatalogItems,
  mergeCategoryMarkupDrafts,
  mergeCategoryMarkupPercents,
} from "./pricing-dashboard-state";

function catalogItem(overrides: Partial<CatalogItemView> = {}): CatalogItemView {
  return {
    id: "item-1",
    loyverseItemId: "product-1",
    productName: "Producto 1",
    variantName: null,
    category: "Bebidas",
    usdCost: "80.00",
    usdPrice: "100.00",
    markupPercent: 20,
    categoryMarkupLocked: false,
    updatedAt: "2026-08-03T00:00:00.000Z",
    ...overrides,
  };
}

function batch(overrides: Partial<CategoryMarkupBatchResult> = {}): CategoryMarkupBatchResult {
  return {
    updatedItems: [],
    updatedCount: 0,
    skippedCount: 0,
    skippedLockedCount: 0,
    skippedWithoutCostCount: 0,
    ...overrides,
  };
}

describe("pricing dashboard state", () => {
  it("distinguishes ready, no-op, and blocked publication markers", () => {
    expect(getSyncStatusMarker(null, false)).toEqual({
      tone: "ready",
      label: "Listo para revisar",
    });
    expect(
      getSyncStatusMarker("No hay variantes con cambios pendientes de publicar.", true),
    ).toEqual({ tone: "neutral", label: "Sin cambios pendientes" });
    expect(getSyncStatusMarker("Guarde la tasa antes de sincronizar.", false)).toEqual({
      tone: "hold",
      label: "Publicación retenida",
    });
  });

  it("does not treat a zero-row category result as an applied margin", () => {
    expect(getCategoryMarkupNoUpdateMessage(batch())).toContain(
      "No se encontraron variantes persistidas",
    );
    expect(
      getCategoryMarkupNoUpdateMessage(batch({ skippedCount: 2, skippedLockedCount: 2 })),
    ).toContain("están protegidas");
    expect(
      getCategoryMarkupNoUpdateMessage(batch({ skippedCount: 2, skippedWithoutCostCount: 2 })),
    ).toContain("costo USD utilizable");
  });

  it("reconciles every table-driving value from a returned category row", () => {
    const updated = catalogItem({
      usdPrice: "160.00",
      markupPercent: 50,
      categoryMarkupLocked: true,
      updatedAt: "2026-08-03T01:00:00.000Z",
    });
    const existing = catalogItem();

    expect(mergeCategoryMarkupCatalogItems([existing], [updated])).toEqual([updated]);
    expect(
      mergeCategoryMarkupDrafts({ "item-1": { usdCost: "80.00", usdPrice: "100.00" } }, [updated]),
    ).toEqual({ "item-1": { usdCost: "80.00", usdPrice: "160.00" } });
    expect(mergeCategoryMarkupPercents({ "item-1": "20" }, [updated])).toEqual({
      "item-1": "50",
    });
    expect(clearCategoryMarkupSaveErrors({ "item-1": "Error previo" }, [updated])).toEqual({});
  });

  it("uses the final category-apply rule to block preview for pending eligible edits", () => {
    const items = [
      catalogItem({ id: "dirty", usdCost: 80 as unknown as string }),
      catalogItem({ id: "locked", categoryMarkupLocked: true }),
      catalogItem({ id: "no-cost", usdCost: null }),
    ];

    expect(
      getCategoryMarkupPendingEditMessage(
        items,
        "Bebidas",
        {
          dirty: { usdCost: "80.00", usdPrice: "120.00" },
          locked: { usdCost: "80.00", usdPrice: "120.00" },
          "no-cost": { usdCost: "10.00", usdPrice: "20.00" },
        },
        { dirty: "20", locked: "20", "no-cost": "20" },
      ),
    ).toBe(
      "Hay 1 producto(s) con ediciones manuales pendientes. Guárdelas o aplique el margen individual y vuelva a intentarlo.",
    );
  });

  it("keeps distinct products and variants as separate units", () => {
    const items = Array.from({ length: 124 }, (_, index) => {
      const productIndex = index < 105 ? index : index - 105;
      return catalogItem({
        id: `variant-${index}`,
        loyverseItemId: `product-${productIndex}`,
        productName: `Producto ${productIndex}`,
        variantName: `Variante ${index}`,
      });
    });

    expect(getCatalogCounts(items)).toEqual({
      productCount: 105,
      variantCount: 124,
      completeVariantCount: 124,
    });
  });
});
