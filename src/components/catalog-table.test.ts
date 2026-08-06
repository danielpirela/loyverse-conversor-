import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { CatalogItemView } from "../shared/contracts";
import { CatalogTable } from "./catalog-table";
import type { CatalogDraft } from "./pricing-dashboard-state";

function catalogItem(): CatalogItemView {
  return {
    id: "item-1",
    loyverseItemId: "product-1",
    productName: "Producto 1",
    variantName: null,
    category: "Bebidas",
    usdCost: "5.50",
    usdPrice: "9.99",
    markupPercent: 45,
    categoryMarkupLocked: false,
    updatedAt: "2026-08-03T00:00:00.000Z",
  };
}

function catalogDraft(overrides: Partial<CatalogDraft> = {}): CatalogDraft {
  return { usdCost: "5.50", usdPrice: "9.99", ...overrides };
}

function renderCatalogTable(
  draft: CatalogDraft,
  {
    hasSavedRate = true,
    isDirty = false,
    canExportShelfLabels = true,
    isShelfLabelPdfExporting = false,
    shelfLabelPdfStatus = "Se descargará 1 etiqueta. Imprima en A4 al 100% (Tamaño real), sin “Ajustar”.",
    shelfLabelPdfStatusTone = "default",
  }: {
    hasSavedRate?: boolean;
    isDirty?: boolean;
    canExportShelfLabels?: boolean;
    isShelfLabelPdfExporting?: boolean;
    shelfLabelPdfStatus?: string;
    shelfLabelPdfStatusTone?: "default" | "warning" | "error";
  } = {},
): string {
  return renderToStaticMarkup(
    createElement(CatalogTable, {
      items: [catalogItem()],
      drafts: { "item-1": draft },
      previewRate: "36.25",
      hasSavedRate,
      savingItemId: null,
      savingLockItemId: null,
      saveErrorsByItemId: {},
      markupPercents: {},
      isItemDirty: () => isDirty,
      onDraftChange: () => {},
      onMarkupPercentChange: () => {},
      onApplyItemMarkup: () => {},
      onToggleCategoryMarkupLock: () => {},
      onSave: () => {},
      onImport: () => {},
      onOpenCategoryMarkup: () => {},
      canExportShelfLabels,
      isShelfLabelPdfExporting,
      shelfLabelPdfStatus,
      shelfLabelPdfStatusTone,
      onExportShelfLabels: () => {},
      applyingCategoryMarkup: null,
      isImporting: false,
    }),
  );
}

describe("CatalogTable", () => {
  it("renders decorative USD markers for nonempty controlled values", () => {
    const markup = renderCatalogTable(catalogDraft());
    const usdMarkers = markup.match(
      /<span(?=[^>]*aria-hidden="true")(?=[^>]*class="catalog-usd-input-wrap__suffix")[^>]*>\$<\/span>/g,
    );

    expect(usdMarkers).toHaveLength(2);
    expect(markup).toContain("Costo en USD para Producto 1");
    expect(markup).toContain("Precio en USD para Producto 1");
    expect(markup).toContain('value="5.50"');
    expect(markup).toContain('value="9.99"');
  });

  it("omits decorative USD markers for empty controlled values", () => {
    const markup = renderCatalogTable(catalogDraft({ usdCost: " ", usdPrice: "" }));

    expect(markup).not.toContain("catalog-usd-input-wrap__suffix");
  });

  it("offers the without-cost filter with its live count", () => {
    const markup = renderCatalogTable(catalogDraft({ usdCost: "0.00" }));

    expect(markup).toContain('<option value="without-cost">Sin costo (1)</option>');
  });

  it("does not present a saved zero cost as ready to synchronize", () => {
    const markup = renderCatalogTable(catalogDraft({ usdCost: "0.00" }));

    expect(markup).toContain("Se requieren valores en USD");
    expect(markup).not.toContain("Listo para sincronizar");
  });

  it.each([
    ["zero", "0.00"],
    ["missing", ""],
  ])("prioritizes the %s USD value problem when no rate is saved", (_label, usdCost) => {
    const markup = renderCatalogTable(catalogDraft({ usdCost }), { hasSavedRate: false });

    expect(markup).toContain("Se requieren valores en USD");
    expect(markup).not.toContain("Se requiere una tasa");
  });

  it("shows the rate requirement for a valid positive USD pair", () => {
    const markup = renderCatalogTable(catalogDraft(), { hasSavedRate: false });

    expect(markup).toContain("Se requiere una tasa");
    expect(markup).not.toContain("Se requieren valores en USD");
  });

  it("keeps unsaved edits ahead of value and rate prerequisites", () => {
    const markup = renderCatalogTable(catalogDraft({ usdCost: "0.00" }), {
      hasSavedRate: false,
      isDirty: true,
    });

    expect(markup).toContain("Cambios en USD sin guardar");
    expect(markup).not.toContain("Se requieren valores en USD");
    expect(markup).not.toContain("Se requiere una tasa");
  });

  it("marks only the first visible row and its safe tutorial controls", () => {
    const markup = renderCatalogTable(catalogDraft());

    expect(markup.match(/data-tutorial="catalog-first-visible-row"/g)).toHaveLength(1);
    expect(markup).toContain('data-tutorial="catalog-filters"');
    expect(markup).toContain('data-tutorial="catalog-filter-toggle"');
    expect(markup).toContain('data-tutorial="catalog-search"');
    expect(markup).toContain('data-tutorial="catalog-state-filter"');
    expect(markup).toContain('data-tutorial="individual-markup"');
    expect(markup).toContain('data-tutorial="category-lock"');
    expect(markup).toContain('data-tutorial="save-usd"');
  });

  it("places the inactive shelf-label action between category markup and filters", () => {
    const markup = renderCatalogTable(catalogDraft());
    const markupIndex = markup.indexOf("Margen por categoría");
    const labelIndex = markup.indexOf("Imprimir etiqueta");
    const filterIndex = markup.indexOf('aria-label="Esconder filtros"');

    expect(markupIndex).toBeGreaterThan(-1);
    expect(labelIndex).toBeGreaterThan(markupIndex);
    expect(filterIndex).toBeGreaterThan(labelIndex);
    expect(markup).toContain("Imprima en A4 al 100% (Tamaño real), sin “Ajustar”.");
  });

  it("disables the shelf-label action and explains invalid effective prices", () => {
    const message = "No se puede imprimir la etiqueta: 1 variante no tiene un precio USD válido.";
    const markup = renderCatalogTable(catalogDraft({ usdPrice: "" }), {
      canExportShelfLabels: false,
      shelfLabelPdfStatus: message,
      shelfLabelPdfStatusTone: "warning",
    });
    const button = markup.match(
      /<button[^>]*aria-describedby="shelf-label-pdf-status"[^>]*>[\s\S]*?<\/button>/,
    )?.[0];

    expect(button).toContain("disabled");
    expect(markup).toContain("catalog-label-export-status--warning");
    expect(markup).toContain(message);
  });

  it("announces the busy label and disables repeated shelf-label exports", () => {
    const markup = renderCatalogTable(catalogDraft(), {
      isShelfLabelPdfExporting: true,
      shelfLabelPdfStatus: "Generando todas las etiquetas del catálogo.",
    });
    const button = markup.match(
      /<button[^>]*aria-busy="true"[^>]*aria-describedby="shelf-label-pdf-status"[^>]*>[\s\S]*?<\/button>/,
    )?.[0];

    expect(button).toContain("disabled");
    expect(button).toContain("Generando etiquetas…");
    expect(button).not.toContain("Imprimir etiqueta");
    expect(markup).toContain('role="status"');
  });

  it("exposes generation failures as alert feedback", () => {
    const markup = renderCatalogTable(catalogDraft(), {
      shelfLabelPdfStatus: "No se pudo generar el PDF de etiquetas.",
      shelfLabelPdfStatusTone: "error",
    });

    expect(markup).toContain('role="alert"');
    expect(markup).toContain("catalog-label-export-status--error");
    expect(markup).toContain("No se pudo generar el PDF de etiquetas.");
  });
});
