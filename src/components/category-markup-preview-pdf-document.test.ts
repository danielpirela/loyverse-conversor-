import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { type Document, Font, pdf, renderToBuffer, Text } from "@react-pdf/renderer";
import {
  Children,
  type ComponentProps,
  isValidElement,
  type ReactElement,
  type ReactNode,
} from "react";
import { describe, expect, it } from "vitest";

import type { CategoryMarkupPreviewPdfSnapshot } from "../domain/pricing/category-markup-preview-pdf";
import { CategoryMarkupPreviewPdfDocument } from "./category-markup-preview-pdf-document";

function previewSnapshot(rowCount: number): CategoryMarkupPreviewPdfSnapshot {
  const directions = ["higher", "lower", "unchanged", "new"] as const;

  return {
    category: "Chucherías",
    marginPercent: 37.5,
    affectedCount: rowCount,
    protectedCount: 2,
    missingCostCount: 3,
    generatedAt: new Date(2026, 7, 3, 14, 5),
    rows: Array.from({ length: rowCount }, (_, index) => ({
      id: `item-${index + 1}`,
      productName: `Producto ${index + 1}`,
      variantName: `Variante ${index + 1}`,
      currentPrice: index === 3 ? null : "10.00",
      newPrice: "16.00",
      direction: directions[index % directions.length],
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
    [
      "CategoryMarkupPreviewPdfHeader",
      "CategoryMarkupPreviewPdfTableHeader",
      "CategoryMarkupPreviewPdfTableRow",
    ].includes(node.type.name)
  ) {
    return collectPdfText((node.type as (props: unknown) => ReactNode)(node.props));
  }
  return Children.toArray(node.props.children).flatMap(collectPdfText);
}

function collectFixedPdfText(node: ReactNode): string[] {
  if (!isValidElement<{ children?: ReactNode; fixed?: boolean }>(node)) {
    return [];
  }
  if (
    typeof node.type === "function" &&
    [
      "CategoryMarkupPreviewPdfHeader",
      "CategoryMarkupPreviewPdfTableHeader",
      "CategoryMarkupPreviewPdfTableRow",
    ].includes(node.type.name)
  ) {
    return collectFixedPdfText((node.type as (props: unknown) => ReactNode)(node.props));
  }
  if (node.props.fixed) {
    return collectPdfText(node);
  }
  return Children.toArray(node.props.children).flatMap(collectFixedPdfText);
}

function countRenderedPdfPages(buffer: Buffer): number {
  return buffer.toString("latin1").match(/\/Type\s*\/Page\b/g)?.length ?? 0;
}

interface PdfLayoutNode {
  props?: { id?: string };
  box?: { top: number; height: number };
  children?: PdfLayoutNode[];
}

interface PdfLayoutDocument {
  children: PdfLayoutNode[];
}

function findLayoutNode(
  node: PdfLayoutNode,
  predicate: (candidate: PdfLayoutNode) => boolean,
): PdfLayoutNode | null {
  if (predicate(node)) return node;
  for (const child of node.children ?? []) {
    const match = findLayoutNode(child, predicate);
    if (match) return match;
  }
  return null;
}

function getLayoutBox(node: PdfLayoutNode | null, label: string): { top: number; height: number } {
  if (!node?.box) throw new Error(`Missing rendered layout box for ${label}.`);
  return node.box;
}

async function renderPdfLayout(
  document: ReactElement<ComponentProps<typeof Document>>,
): Promise<PdfLayoutDocument> {
  const require = createRequire(import.meta.url);
  const rendererEntry = require.resolve("@react-pdf/renderer");
  const layoutEntry = resolve(dirname(rendererEntry), "../../layout/lib/index.js");
  const layoutModule = (await import(pathToFileURL(layoutEntry).href)) as {
    default: (documentNode: unknown, fontStore: unknown) => Promise<PdfLayoutDocument>;
  };
  const renderer = pdf(document);

  return layoutModule.default(renderer.container.document, Font);
}

describe("CategoryMarkupPreviewPdfDocument", () => {
  it("renders repeated review headers, every row, summary, and non-applied warning", async () => {
    const rowCount = 30;
    const snapshot = previewSnapshot(rowCount);
    const document = CategoryMarkupPreviewPdfDocument({ snapshot }) as ReactElement<
      ComponentProps<typeof Document>
    >;
    const renderedDocument = await renderToBuffer(document);
    const reportText = collectPdfText(document);
    const fixedText = collectFixedPdfText(document);

    expect(renderedDocument.byteLength).toBeGreaterThan(0);
    expect(Children.toArray(document.props.children)).toHaveLength(1);
    expect(countRenderedPdfPages(renderedDocument)).toBeGreaterThan(1);
    expect(fixedText).toContain("Multitienda Providencia C.A.");
    expect(fixedText).toContain("PRODUCTO / VARIANTE");
    expect(reportText).toContain("Vista previa no aplicada de margen por categoría");
    expect(reportText).toContain(
      "Nada fue aplicado. Este PDF no modifica precios ni guarda cambios.",
    );
    expect(reportText).toContain("Chucherías");
    expect(reportText).toContain("37,5 %");
    expect(reportText).toContain("2");
    expect(reportText).toContain("3");
    expect(reportText).toContain("Producto 30");
    expect(reportText).toContain("Variante 30");
    expect(reportText).toContain("US$ 10.00");
    expect(reportText).toContain("US$ 16.00");
    expect(reportText).toContain("Sin precio válido");
    expect(reportText).toContain("Sube");
    expect(reportText).toContain("Baja");
    expect(reportText).toContain("Sin cambio");
    expect(reportText).toContain("Precio nuevo");
    expect(reportText).toContain("3 ago. 2026, 2:05 p. m.");
  });

  it("lets the renderer split one adversarially tall row without truncating its text", async () => {
    const productName = "Producto con nombre extraordinariamente largo ".repeat(180);
    const variantName = "Variante con descripción completa y sin truncar ".repeat(180);
    const snapshot = previewSnapshot(1);
    snapshot.rows[0].productName = productName;
    snapshot.rows[0].variantName = variantName;
    const document = CategoryMarkupPreviewPdfDocument({ snapshot }) as ReactElement<
      ComponentProps<typeof Document>
    >;

    const renderedDocument = await renderToBuffer(document);
    const reportText = collectPdfText(document);

    expect(Children.toArray(document.props.children)).toHaveLength(1);
    expect(countRenderedPdfPages(renderedDocument)).toBeGreaterThan(1);
    expect(reportText).toContain(productName);
    expect(reportText).toContain(variantName);
  });

  it("reserves the complete repeated header height before the first row on every page", async () => {
    const snapshot = previewSnapshot(30);
    snapshot.category = "Categoría estacional con nombre operativo completo ".repeat(12);
    const document = CategoryMarkupPreviewPdfDocument({ snapshot }) as ReactElement<
      ComponentProps<typeof Document>
    >;

    const layout = await renderPdfLayout(document);

    expect(layout.children.length).toBeGreaterThan(1);
    for (const [pageIndex, page] of layout.children.entries()) {
      const header = findLayoutNode(
        page,
        (node) => node.props?.id === "category-markup-preview-pdf-header",
      );
      const firstRow = findLayoutNode(
        page,
        (node) => node.props?.id?.startsWith("category-markup-preview-pdf-row-") === true,
      );
      const headerBox = getLayoutBox(header, `header on page ${pageIndex + 1}`);
      const firstRowBox = getLayoutBox(firstRow, `first row on page ${pageIndex + 1}`);

      expect(headerBox.top + headerBox.height).toBeLessThanOrEqual(firstRowBox.top);
    }
  });
});
