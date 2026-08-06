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
import { createShelfLabelPdfSnapshot } from "../domain/pricing/shelf-label-pdf";
import type { CatalogItemView } from "../shared/contracts";
import { ShelfLabelPdfDocument } from "./shelf-label-pdf-document";

function catalogItem(index: number, overrides: Partial<CatalogItemView> = {}): CatalogItemView {
  return {
    id: `item-${index}`,
    productName: `Producto ${index}`,
    variantName: `Variante ${index}`,
    category: "General",
    usdCost: "5.00",
    usdPrice: "9.99",
    markupPercent: 49.95,
    categoryMarkupLocked: false,
    updatedAt: "2026-08-06T12:00:00.000Z",
    ...overrides,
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
  if (typeof node.type === "function" && node.type.name === "ShelfLabel") {
    return collectPdfText((node.type as (props: unknown) => ReactNode)(node.props));
  }
  return Children.toArray(node.props.children).flatMap(collectPdfText);
}

interface LimitedTextProps {
  children?: ReactNode;
  style?: { maxLines?: number; textOverflow?: string };
}

function collectTextElements(node: ReactNode): ReactElement<LimitedTextProps>[] {
  if (!isValidElement<{ children?: ReactNode }>(node)) {
    return [];
  }
  if (node.type === Text) {
    return [node as ReactElement<LimitedTextProps>];
  }
  if (typeof node.type === "function" && node.type.name === "ShelfLabel") {
    return collectTextElements((node.type as (props: unknown) => ReactNode)(node.props));
  }
  return Children.toArray(node.props.children).flatMap(collectTextElements);
}

function textContent(node: ReactNode): string {
  return collectPdfText(node).join("");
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

describe("ShelfLabelPdfDocument", () => {
  it("renders all 342 labels on nine explicit A4 pages with the exact legend", async () => {
    const items = Array.from({ length: 342 }, (_, index) => catalogItem(index + 1));
    const snapshot = createShelfLabelPdfSnapshot({
      items,
      drafts: {},
      generatedAt: new Date(2026, 7, 6, 9, 30),
    });
    const document = ShelfLabelPdfDocument({ snapshot }) as ReactElement<
      ComponentProps<typeof Document>
    >;
    const pages = Children.toArray(document.props.children);
    const reportText = collectPdfText(document);
    const renderedDocument = await renderToBuffer(document);

    expect(pages).toHaveLength(9);
    expect(countRenderedPdfPages(renderedDocument)).toBe(9);
    expect(reportText.filter((text) => text === "Precio $ REF")).toHaveLength(342);
    expect(reportText.filter((text) => text === "$9.99")).toHaveLength(342);
    expect(reportText).toContain("Producto 1");
    expect(reportText).toContain("Producto 342");
    expect(reportText).toContain("Variante 342");
  });

  it("caps long product and variant copy while omitting an absent variant line", async () => {
    const longProductName = "Producto artesanal con nombre de anaquel muy extenso ".repeat(8);
    const longVariantName = "Presentación familiar de edición especial ".repeat(4);
    const snapshot = createShelfLabelPdfSnapshot({
      items: [
        catalogItem(1, { productName: longProductName, variantName: longVariantName }),
        catalogItem(2, { variantName: null }),
      ],
      drafts: {},
      generatedAt: new Date(2026, 7, 6, 9, 30),
    });
    const document = ShelfLabelPdfDocument({ snapshot }) as ReactElement<
      ComponentProps<typeof Document>
    >;
    const textElements = collectTextElements(document);
    const expectedVariantName = longVariantName.trim();
    const productText = textElements.find((element) => textContent(element) === longProductName);
    const variantText = textElements.find(
      (element) => textContent(element) === expectedVariantName,
    );

    expect((await renderToBuffer(document)).byteLength).toBeGreaterThan(0);
    expect(productText?.props.style).toMatchObject({ maxLines: 3, textOverflow: "ellipsis" });
    expect(variantText?.props.style).toMatchObject({ maxLines: 1, textOverflow: "ellipsis" });
    expect(collectPdfText(document).filter((text) => text === expectedVariantName)).toHaveLength(1);
  });

  it("keeps the maximum valid USD price on one line inside the label", async () => {
    const snapshot = createShelfLabelPdfSnapshot({
      items: [catalogItem(1, { usdPrice: "999999999999.99" })],
      drafts: {},
      generatedAt: new Date(2026, 7, 6, 9, 30),
    });
    const document = ShelfLabelPdfDocument({ snapshot }) as ReactElement<
      ComponentProps<typeof Document>
    >;
    const layout = await renderPdfLayout(document);
    const labelBox = getLayoutBox(
      findLayoutNode(layout.children[0], (node) => node.props?.id === "shelf-label-item-1"),
      "maximum-price label",
    );
    const priceBox = getLayoutBox(
      findLayoutNode(layout.children[0], (node) => node.props?.id === "shelf-label-price-item-1"),
      "maximum price",
    );

    expect(collectPdfText(document)).toContain("Precio $ REF");
    expect(collectPdfText(document)).toContain("$999999999999.99");
    expect(priceBox.height).toBeLessThan(20);
    expect(priceBox.top + priceBox.height).toBeLessThanOrEqual(labelBox.top + labelBox.height);
  });
});
