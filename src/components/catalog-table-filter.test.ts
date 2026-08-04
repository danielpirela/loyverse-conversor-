import { describe, expect, it } from "vitest";

import type { CatalogItemView } from "../shared/contracts";
import {
  filterCatalogItems,
  getCatalogFilterEmptyState,
  getCatalogStateCounts,
  getVisibleCatalogItems,
  hasNoEffectiveUsdCost,
  hasNoUsdCost,
} from "./catalog-table-filter";

function catalogItem(id: string, overrides: Partial<CatalogItemView> = {}): CatalogItemView {
  return {
    id,
    loyverseItemId: `product-${id}`,
    productName: `Producto ${id}`,
    variantName: null,
    category: "Bebidas",
    usdCost: "5.00",
    usdPrice: "9.00",
    markupPercent: null,
    categoryMarkupLocked: false,
    updatedAt: "2026-08-03T00:00:00.000Z",
    ...overrides,
  };
}

describe("catalog table filters", () => {
  it.each([
    ["null", null],
    ["missing", undefined],
    ["empty", ""],
    ["whitespace", "   "],
    ["string zero", "0"],
    ["decimal string zero", "0.00"],
    ["comma decimal zero", "0,00"],
    ["numeric runtime zero", 0],
  ])("classifies %s as without cost", (_label, value) => {
    expect(hasNoUsdCost(value)).toBe(true);
  });

  it.each([
    ["positive", "0.01"],
    ["malformed", "abc"],
    ["negative", "-1"],
    ["zero with over-precision", "0.000"],
    ["non-finite NaN", Number.NaN],
    ["non-finite infinity", Number.POSITIVE_INFINITY],
    ["out of range", "1000000000000.00"],
  ])("does not classify %s values as without cost", (_label, value) => {
    expect(hasNoUsdCost(value)).toBe(false);
  });

  it("uses an effective draft cost when present and persisted cost otherwise", () => {
    const positive = catalogItem("positive", { usdCost: "5.00" });
    const zero = catalogItem("zero", { usdCost: "0.00" });
    const runtimeZero = { ...zero, usdCost: 0 } as unknown as CatalogItemView;
    const runtimeMissing = { ...zero } as Partial<CatalogItemView>;
    delete runtimeMissing.usdCost;

    expect(hasNoEffectiveUsdCost(positive, undefined)).toBe(false);
    expect(hasNoEffectiveUsdCost(zero, undefined)).toBe(true);
    expect(hasNoEffectiveUsdCost(runtimeZero, undefined)).toBe(true);
    expect(hasNoEffectiveUsdCost(runtimeMissing as CatalogItemView, undefined)).toBe(true);
    expect(hasNoEffectiveUsdCost(positive, { usdCost: " " })).toBe(true);
    expect(hasNoEffectiveUsdCost(positive, { usdCost: "0.00" })).toBe(true);
    expect(hasNoEffectiveUsdCost(positive, { usdCost: 0 })).toBe(true);
    expect(hasNoEffectiveUsdCost(zero, { usdCost: "4.25" })).toBe(false);
    expect(hasNoEffectiveUsdCost(zero, { usdCost: "invalid" })).toBe(false);
  });

  it("composes without-cost filtering with search and category", () => {
    const items = [
      catalogItem("water", { productName: "Agua", category: "Bebidas", usdCost: null }),
      catalogItem("juice", { productName: "Jugo", category: "Bebidas", usdCost: "0.00" }),
      catalogItem("rice", { productName: "Arroz", category: "Víveres", usdCost: "0.00" }),
      catalogItem("coffee", { productName: "Café", category: "Bebidas", usdCost: "3.00" }),
    ];
    const drafts = {
      water: { usdCost: "", usdPrice: "2.00" },
      juice: { usdCost: "0", usdPrice: "3.00" },
      rice: { usdCost: "0.00", usdPrice: "4.00" },
      coffee: { usdCost: "3.00", usdPrice: "5.00" },
    };

    expect(
      filterCatalogItems({
        items,
        drafts,
        searchQuery: "ju",
        selectedCategory: "Bebidas",
        selectedState: "without-cost",
        isItemDirty: () => false,
      }).map((item) => item.id),
    ).toEqual(["juice"]);
  });

  it("preserves the existing missing, unsaved, and saved status semantics", () => {
    const items = [catalogItem("missing"), catalogItem("unsaved"), catalogItem("saved")];
    const drafts = {
      missing: { usdCost: "", usdPrice: "9.00" },
      unsaved: { usdCost: "5.00", usdPrice: "9.00" },
      saved: { usdCost: "5.00", usdPrice: "9.00" },
    };
    const dirtyIds = new Set(["unsaved"]);
    const filterByState = (selectedState: string) =>
      filterCatalogItems({
        items,
        drafts,
        searchQuery: "",
        selectedCategory: "",
        selectedState,
        isItemDirty: (item) => dirtyIds.has(item.id),
      }).map((item) => item.id);

    expect(filterByState("missing-price")).toEqual(["missing"]);
    expect(filterByState("unsaved")).toEqual(["unsaved"]);
    expect(filterByState("saved")).toEqual(["saved"]);
    expect(getCatalogStateCounts(items, drafts, (item) => dirtyIds.has(item.id))).toEqual({
      missing: 1,
      withoutCost: 1,
      unsaved: 1,
      saved: 1,
    });
  });

  it("defaults to the first page and clamps a show-all result after filtering", () => {
    const items = Array.from({ length: 25 }, (_, index) => index);

    expect(getVisibleCatalogItems(items, false, 20)).toHaveLength(20);
    expect(getVisibleCatalogItems(items.slice(0, 3), true, 20)).toEqual([0, 1, 2]);
  });

  it("selects the without-cost empty state without replacing search feedback", () => {
    expect(getCatalogFilterEmptyState("", "", "without-cost")).toBe(
      "No hay productos sin costo entre los productos visibles.",
    );
    expect(getCatalogFilterEmptyState("café", "", "without-cost")).toBe(
      "Ningún producto coincide con los filtros actuales.",
    );
  });
});
