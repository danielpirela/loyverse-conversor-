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

function renderCatalogTable(draft: CatalogDraft): string {
  return renderToStaticMarkup(
    createElement(CatalogTable, {
      items: [catalogItem()],
      drafts: { "item-1": draft },
      previewRate: "36.25",
      hasSavedRate: true,
      savingItemId: null,
      savingLockItemId: null,
      saveErrorsByItemId: {},
      markupPercents: {},
      isItemDirty: () => false,
      onDraftChange: () => {},
      onMarkupPercentChange: () => {},
      onApplyItemMarkup: () => {},
      onToggleCategoryMarkupLock: () => {},
      onSave: () => {},
      onImport: () => {},
      onOpenCategoryMarkup: () => {},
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
});
