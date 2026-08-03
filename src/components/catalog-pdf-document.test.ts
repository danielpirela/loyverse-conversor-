import { type Document, renderToBuffer, Text } from "@react-pdf/renderer";
import {
  Children,
  type ComponentProps,
  isValidElement,
  type ReactElement,
  type ReactNode,
} from "react";
import { describe, expect, it } from "vitest";

import { CATALOG_PDF_ROWS_PER_PAGE, type CatalogPdfSnapshot } from "../domain/pricing/catalog-pdf";
import { CatalogPdfDocument } from "./catalog-pdf-document";

function catalogPdfSnapshot(rowCount: number): CatalogPdfSnapshot {
  return {
    exchangeRate: "36.250000",
    rateDate: "2026-08-02",
    generatedAt: new Date(2026, 7, 2, 9, 30),
    includesUnsavedLocalChanges: false,
    rows: Array.from({ length: rowCount }, (_, index) => ({
      id: `item-${index + 1}`,
      productName: `Producto ${index + 1}`,
      variantName: "Presentación regular",
      category: "General",
      usdCost: "4.50",
      usdPrice: "9.99",
      vesPrice: "362.14",
      markupPercent: 54.95,
    })),
  };
}

function collectPdfText(node: ReactNode): string[] {
  if (typeof node === "string" || typeof node === "number") {
    return [String(node)];
  }

  if (!isValidElement<{ children?: ReactNode }>(node)) {
    return [];
  }

  if (node.type === Text) {
    return [Children.toArray(node.props.children).flatMap(collectPdfText).join("")];
  }

  if (
    typeof node.type === "function" &&
    (node.type.name === "CatalogPdfTableHeader" || node.type.name === "CatalogPdfTableRow")
  ) {
    // Expand local table components so assertions do not depend on compressed PDF stream internals.
    return collectPdfText((node.type as (props: unknown) => ReactNode)(node.props));
  }

  return Children.toArray(node.props.children).flatMap(collectPdfText);
}

describe("CatalogPdfDocument", () => {
  it("repeats the company and rate header without a rate table column across 100+ rows", async () => {
    const rowCount = 104;
    const expectedPageCount = Math.ceil(rowCount / CATALOG_PDF_ROWS_PER_PAGE);
    const snapshot = catalogPdfSnapshot(rowCount);
    const document = CatalogPdfDocument({ snapshot }) as ReactElement<
      ComponentProps<typeof Document>
    >;
    const renderedDocument = await renderToBuffer(document);
    const reportText = collectPdfText(document);

    expect(renderedDocument.byteLength).toBeGreaterThan(0);
    expect(reportText).toContain("Multitienda Providencia C.A.");
    expect(reportText).toContain("COSTO USD");
    expect(reportText).toContain("US$ 4.50");
    expect(reportText).toContain("US$ 9.99");
    expect(reportText).not.toContain("TASA BCV");
    expect(reportText).not.toContain("Bs. 36.250000");
    expect(
      reportText.filter((text) => text === "Tasa aplicada: 1 USD = Bs. 36.250000"),
    ).toHaveLength(expectedPageCount);
    expect(reportText.filter((text) => text === "Multitienda Providencia C.A.")).toHaveLength(
      expectedPageCount,
    );
  });
});
