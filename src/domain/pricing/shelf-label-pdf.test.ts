import { describe, expect, it } from "vitest";

import type { CatalogItemView } from "../../shared/contracts";
import {
  createShelfLabelPdfSnapshot,
  formatShelfLabelUsdPrice,
  getShelfLabelPdfAvailability,
  getShelfLabelPdfFilename,
  getShelfLabelPriceFontSize,
  paginateShelfLabelPdfLabels,
  SHELF_LABELS_PER_PAGE,
} from "./shelf-label-pdf";

function catalogItem(overrides: Partial<CatalogItemView> = {}): CatalogItemView {
  return {
    id: "item-1",
    productName: "Café de origen",
    variantName: "Bolsa 250 g",
    category: "Bebidas",
    usdCost: "1.00",
    usdPrice: "3.00",
    markupPercent: 66.67,
    categoryMarkupLocked: false,
    updatedAt: "2026-08-06T12:00:00.000Z",
    ...overrides,
  };
}

describe("shelf-label PDF snapshot", () => {
  it("uses draft price precedence, persisted fallback, normalization, and stable catalog order", () => {
    const snapshot = createShelfLabelPdfSnapshot({
      items: [
        catalogItem({ id: "item-2", productName: "Segundo", usdPrice: "2.25" }),
        catalogItem({ id: "item-1", productName: "Primero", usdPrice: "1.50" }),
      ],
      drafts: { "item-2": { usdPrice: " 4.5 " } },
      generatedAt: new Date(2026, 7, 6, 9, 30),
    });

    expect(snapshot.pages.flat()).toEqual([
      {
        id: "item-2",
        productName: "Segundo",
        variantName: "Bolsa 250 g",
        usdPrice: "4.50",
      },
      {
        id: "item-1",
        productName: "Primero",
        variantName: "Bolsa 250 g",
        usdPrice: "1.50",
      },
    ]);
    expect(snapshot.includesUnsavedLocalChanges).toBe(true);
  });

  it("rejects every missing or invalid effective price without falling back from an existing draft", () => {
    const items = [
      catalogItem({ id: "item-1", usdPrice: "9.99" }),
      catalogItem({ id: "item-2", usdPrice: null }),
      catalogItem({ id: "item-3", usdPrice: "3.00" }),
    ];
    const drafts = {
      "item-1": { usdPrice: "" },
      "item-3": { usdPrice: "not-a-price" },
    };
    const availability = getShelfLabelPdfAvailability({ items, drafts });

    expect(availability).toEqual({
      isAvailable: false,
      reason:
        "No se pueden imprimir las etiquetas: 3 variantes no tienen un precio USD válido. Corrija los precios antes de continuar.",
      invalidPriceCount: 3,
    });
    expect(() =>
      createShelfLabelPdfSnapshot({ items, drafts, generatedAt: new Date(2026, 7, 6) }),
    ).toThrow(availability.reason);
  });

  it("requires an imported catalog before export", () => {
    expect(getShelfLabelPdfAvailability({ items: [], drafts: {} })).toEqual({
      isAvailable: false,
      reason: "Importe un catálogo antes de imprimir etiquetas.",
      invalidPriceCount: 0,
    });
  });

  it("creates nine immutable 40-label pages for all 342 variants", () => {
    const items = Array.from({ length: 342 }, (_, index) =>
      catalogItem({
        id: `item-${index + 1}`,
        productName: `Producto ${index + 1}`,
        variantName: index % 2 === 0 ? `Variante ${index + 1}` : null,
        usdPrice: (index + 1).toFixed(2),
      }),
    );
    const snapshot = createShelfLabelPdfSnapshot({
      items,
      drafts: {},
      generatedAt: new Date(2026, 7, 6, 9, 30),
    });

    expect(SHELF_LABELS_PER_PAGE).toBe(40);
    expect(snapshot.pages).toHaveLength(9);
    expect(snapshot.pages.slice(0, 8).every((page) => page.length === 40)).toBe(true);
    expect(snapshot.pages[8]).toHaveLength(22);
    expect(snapshot.labelCount).toBe(342);
    expect(snapshot.pages.flat().map((label) => label.id)).toEqual(items.map((item) => item.id));
    expect(Object.isFrozen(snapshot)).toBe(true);
    expect(Object.isFrozen(snapshot.pages)).toBe(true);
    expect(snapshot.pages.every((page) => Object.isFrozen(page))).toBe(true);
    expect(snapshot.pages.flat().every((label) => Object.isFrozen(label))).toBe(true);
  });

  it("validates chunk sizes and formats the normalized value and filename", () => {
    expect(() => paginateShelfLabelPdfLabels([], 0)).toThrow(
      "La cantidad de etiquetas por página debe ser un entero positivo.",
    );
    const regularPrice = formatShelfLabelUsdPrice("3.5");
    const maximumPrice = formatShelfLabelUsdPrice("999999999999.99");

    expect(regularPrice).toBe("$3.50");
    expect(getShelfLabelPriceFontSize(regularPrice)).toBe(16);
    expect(maximumPrice).toBe("$999999999999.99");
    expect(getShelfLabelPriceFontSize(maximumPrice)).toBe(14);
    expect(getShelfLabelPdfFilename(new Date(2026, 7, 6, 9, 30))).toBe(
      "etiquetas-precios-2026-08-06.pdf",
    );
  });
});
