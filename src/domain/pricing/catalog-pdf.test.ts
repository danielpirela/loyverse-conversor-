import { describe, expect, it } from "vitest";

import type { CatalogItemView } from "../../shared/contracts";
import {
  CATALOG_PDF_ROWS_PER_PAGE,
  type CatalogPdfRow,
  createCatalogPdfSnapshot,
  getCatalogPdfExportAvailability,
  getCatalogPdfFilename,
  paginateCatalogPdfRows,
} from "./catalog-pdf";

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
    updatedAt: "2026-08-02T12:00:00.000Z",
    ...overrides,
  };
}

describe("catalog PDF snapshot", () => {
  it("uses current local USD cost and price drafts with decimal VES rounding", () => {
    const snapshot = createCatalogPdfSnapshot({
      items: [catalogItem()],
      drafts: {
        "item-1": {
          usdCost: "0.50",
          usdPrice: "1.01",
        },
      },
      exchangeRate: "36.255",
      rateDate: "2026-08-02",
      generatedAt: new Date(2026, 7, 2, 9, 30),
      includesUnsavedLocalChanges: true,
    });

    expect(snapshot.exchangeRate).toBe("36.255000");
    expect(snapshot.rows).toEqual([
      {
        id: "item-1",
        productName: "Café de origen",
        variantName: "Bolsa 250 g",
        category: "Bebidas",
        usdCost: "0.50",
        usdPrice: "1.01",
        vesPrice: "36.62",
        markupPercent: 50.5,
      },
    ]);
    expect(snapshot.rows[0]).not.toHaveProperty("exchangeRate");
    expect(snapshot.includesUnsavedLocalChanges).toBe(true);
  });

  it("uses the persisted USD cost when a catalog row has no local draft", () => {
    const snapshot = createCatalogPdfSnapshot({
      items: [catalogItem({ usdCost: "1.25", usdPrice: "2.50" })],
      drafts: {},
      exchangeRate: "36.25",
      rateDate: "2026-08-02",
      generatedAt: new Date(2026, 7, 2, 9, 30),
      includesUnsavedLocalChanges: false,
    });

    expect(snapshot.rows[0]).toMatchObject({
      usdCost: "1.25",
      usdPrice: "2.50",
      vesPrice: "90.63",
      markupPercent: 50,
    });
  });

  it("keeps incomplete catalog rows in the snapshot instead of omitting them", () => {
    const snapshot = createCatalogPdfSnapshot({
      items: [catalogItem(), catalogItem({ id: "item-2", productName: "Producto pendiente" })],
      drafts: {
        "item-1": { usdCost: "1.00", usdPrice: "3.00" },
        "item-2": { usdCost: "", usdPrice: "" },
      },
      exchangeRate: "36.25",
      rateDate: "2026-08-02",
      generatedAt: new Date(2026, 7, 2, 9, 30),
      includesUnsavedLocalChanges: true,
    });

    expect(snapshot.rows).toHaveLength(2);
    expect(snapshot.rows[1]).toMatchObject({
      id: "item-2",
      usdCost: null,
      usdPrice: null,
      vesPrice: null,
      markupPercent: null,
    });
  });

  it("paginates every row in order and creates a safe date-based filename", () => {
    const rows: CatalogPdfRow[] = Array.from({ length: 104 }, (_, index) => ({
      id: `item-${index + 1}`,
      productName: `Producto ${index + 1}`,
      variantName: null,
      category: "General",
      usdCost: "8.00",
      usdPrice: "10.00",
      vesPrice: "362.50",
      markupPercent: 20,
    }));

    const pages = paginateCatalogPdfRows(rows);

    expect(pages).toHaveLength(Math.ceil(104 / CATALOG_PDF_ROWS_PER_PAGE));
    expect(pages.flat().map((row) => row.id)).toEqual(rows.map((row) => row.id));
    expect(getCatalogPdfFilename(new Date(2026, 7, 2, 9, 30))).toBe(
      "catalogo-precios-2026-08-02.pdf",
    );
  });

  it("requires both catalog rows and a valid rate before enabling the export action", () => {
    expect(getCatalogPdfExportAvailability(0, "36.25")).toEqual({
      isAvailable: false,
      reason: "Importe un catálogo antes de exportar el PDF.",
    });
    expect(getCatalogPdfExportAvailability(1, null)).toEqual({
      isAvailable: false,
      reason: "Ingrese una tasa BCV válida para exportar los precios en bolívares.",
    });
    expect(getCatalogPdfExportAvailability(1, "36.25")).toEqual({
      isAvailable: true,
      reason: null,
    });
  });

  it("accepts numeric and string rates while rejecting invalid runtime values", () => {
    expect(getCatalogPdfExportAvailability(1, 36.25)).toEqual({
      isAvailable: true,
      reason: null,
    });
    expect(getCatalogPdfExportAvailability(1, "36.25")).toEqual({
      isAvailable: true,
      reason: null,
    });

    for (const previewRate of ["", "no es una tasa", Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(getCatalogPdfExportAvailability(1, previewRate)).toEqual({
        isAvailable: false,
        reason: "Ingrese una tasa BCV válida para exportar los precios en bolívares.",
      });
    }
  });
});
