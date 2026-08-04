import { describe, expect, it } from "vitest";

import { calculateMarkupPrice } from "../domain/pricing/money";
import type { CatalogItemView } from "../shared/contracts";
import {
  type CategoryMarkupModalState,
  categoryMarkupModalReducer,
  createCategoryMarkupPreview,
  getCategoryMarkupEmptyStateMessage,
  getCategoryMarkupSubmissionDecision,
  getCategoryMarkupSubmitIntent,
  initialCategoryMarkupModalState,
} from "./category-markup-preview";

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

describe("category markup preview", () => {
  it("accepts numeric USD values leaked by server serialization", () => {
    const preview = createCategoryMarkupPreview(
      [
        catalogItem({
          usdCost: 80 as unknown as string,
          usdPrice: 100 as unknown as string,
        }),
      ],
      "Bebidas",
      50,
    );

    expect(preview).toMatchObject({
      eligibleCount: 1,
      skippedWithoutCostCount: 0,
      rows: [
        {
          currentPrice: "100.00",
          newPrice: "160.00",
          direction: "higher",
        },
      ],
    });
  });

  it("uses the established markup calculation for every eligible row", () => {
    const preview = createCategoryMarkupPreview(
      [catalogItem({ usdCost: "80.00", usdPrice: "100.00" })],
      "Bebidas",
      50,
    );

    expect(preview.rows[0]?.newPrice).toBe(calculateMarkupPrice("80.00", 50));
    expect(preview.rows[0]?.direction).toBe("higher");
  });

  it("excludes locked and no-cost rows while preserving their separate counts", () => {
    const preview = createCategoryMarkupPreview(
      [
        catalogItem({ id: "eligible", variantName: "Grande" }),
        catalogItem({ id: "locked", categoryMarkupLocked: true, usdCost: null }),
        catalogItem({ id: "no-cost", usdCost: "not-a-price" }),
        catalogItem({ id: "other-category", category: "Comida" }),
      ],
      "Bebidas",
      20,
    );

    expect(preview).toMatchObject({
      eligibleCount: 1,
      skippedLockedCount: 1,
      skippedWithoutCostCount: 1,
    });
    expect(preview.rows.map((row) => row.id)).toEqual(["eligible"]);
    expect(preview.rows[0]?.variantName).toBe("Grande");
  });

  it("keeps malformed and non-finite runtime costs ineligible without throwing", () => {
    const preview = createCategoryMarkupPreview(
      [
        catalogItem({ id: "nan", usdCost: Number.NaN as unknown as string }),
        catalogItem({ id: "infinity", usdCost: Number.POSITIVE_INFINITY as unknown as string }),
        catalogItem({ id: "object", usdCost: { value: 80 } as unknown as string }),
        catalogItem({ id: "precision", usdCost: 80.001 as unknown as string }),
      ],
      "Bebidas",
      50,
    );

    expect(preview).toMatchObject({
      eligibleCount: 0,
      skippedWithoutCostCount: 4,
      rows: [],
    });
  });

  it("explains why an empty preview has no eligible products", () => {
    expect(
      getCategoryMarkupEmptyStateMessage(
        createCategoryMarkupPreview([catalogItem({ categoryMarkupLocked: true })], "Bebidas", 50),
      ),
    ).toContain("Todos los productos");

    expect(
      getCategoryMarkupEmptyStateMessage(
        createCategoryMarkupPreview([catalogItem({ usdCost: null })], "Bebidas", 50),
      ),
    ).toContain("costo USD válido");

    expect(
      getCategoryMarkupEmptyStateMessage(
        createCategoryMarkupPreview(
          [
            catalogItem({ categoryMarkupLocked: true }),
            catalogItem({ id: "no-cost", usdCost: null }),
          ],
          "Bebidas",
          50,
        ),
      ),
    ).toBe("No hay productos elegibles: 1 con protección y 1 con costo USD faltante o inválido.");

    expect(getCategoryMarkupEmptyStateMessage(createCategoryMarkupPreview([], "Bebidas", 50))).toBe(
      "No hay productos que coincidan con esta categoría.",
    );
  });

  it("handles missing or invalid current prices and identifies unchanged prices", () => {
    const preview = createCategoryMarkupPreview(
      [
        catalogItem({ id: "missing", usdPrice: null }),
        catalogItem({ id: "invalid", usdPrice: "invalid" }),
        catalogItem({ id: "unchanged", usdPrice: "100" }),
      ],
      "Bebidas",
      20,
    );

    expect(
      preview.rows.map(({ currentPrice, direction }) => ({ currentPrice, direction })),
    ).toEqual([
      { currentPrice: null, direction: "new" },
      { currentPrice: null, direction: "new" },
      { currentPrice: "100.00", direction: "unchanged" },
    ]);
  });

  it("returns a blocking validation message instead of throwing for an overflowing price", () => {
    const preview = createCategoryMarkupPreview(
      [catalogItem({ productName: "Precio límite", usdCost: "999999999999.99" })],
      "Bebidas",
      50,
    );

    expect(preview.eligibleCount).toBe(1);
    expect(preview.rows).toEqual([]);
    expect(preview.validationMessage).toContain("Precio límite");
    expect(preview.validationMessage).toContain("supera el límite USD permitido");
  });
});

describe("category markup modal state", () => {
  it("requires preview before returning the exact apply payload", () => {
    let state = categoryMarkupModalReducer(initialCategoryMarkupModalState, {
      type: "select-category",
      category: "Bebidas",
    });
    state = categoryMarkupModalReducer(state, { type: "change-percent", percent: "37.5" });

    expect(getCategoryMarkupSubmitIntent(state)).toEqual({ kind: "preview" });

    const preview = createCategoryMarkupPreview([catalogItem()], "Bebidas", 37.5);
    expect(
      getCategoryMarkupSubmissionDecision(state, {
        isApplying: false,
        pendingEditMessage: null,
        preview,
      }),
    ).toEqual({ kind: "preview" });

    state = categoryMarkupModalReducer(state, { type: "show-preview" });
    expect(
      getCategoryMarkupSubmissionDecision(state, {
        isApplying: false,
        pendingEditMessage: null,
        preview,
      }),
    ).toEqual({
      kind: "apply",
      category: "Bebidas",
      percent: 37.5,
    });
  });

  it("preserves inputs when going back and clears them on reset", () => {
    let state: CategoryMarkupModalState = {
      step: "preview" as const,
      selectedCategory: "Bebidas",
      percent: "42",
    };

    state = categoryMarkupModalReducer(state, { type: "back" });
    expect(state).toEqual({ step: "edit", selectedCategory: "Bebidas", percent: "42" });

    state = categoryMarkupModalReducer(state, { type: "reset" });
    expect(state).toEqual(initialCategoryMarkupModalState);
  });

  it("blocks pending edits, overflow, and every submission while applying", () => {
    const editState: CategoryMarkupModalState = {
      step: "edit",
      selectedCategory: "Bebidas",
      percent: "50",
    };
    const safePreview = createCategoryMarkupPreview([catalogItem()], "Bebidas", 50);
    const pendingEditMessage = "Hay 1 producto(s) con ediciones manuales pendientes.";

    expect(
      getCategoryMarkupSubmissionDecision(editState, {
        isApplying: false,
        pendingEditMessage,
        preview: safePreview,
      }),
    ).toEqual({ kind: "blocked", message: pendingEditMessage });

    const previewState = categoryMarkupModalReducer(editState, { type: "show-preview" });
    const overflowPreview = createCategoryMarkupPreview(
      [catalogItem({ usdCost: "999999999999.99" })],
      "Bebidas",
      50,
    );
    expect(
      getCategoryMarkupSubmissionDecision(previewState, {
        isApplying: false,
        pendingEditMessage: null,
        preview: overflowPreview,
      }).kind,
    ).toBe("blocked");
    expect(
      getCategoryMarkupSubmissionDecision(previewState, {
        isApplying: true,
        pendingEditMessage: null,
        preview: safePreview,
      }),
    ).toEqual({ kind: "idle" });
  });
});
