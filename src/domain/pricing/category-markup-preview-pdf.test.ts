import { describe, expect, it } from "vitest";

import {
  type CategoryMarkupPreviewPdfRow,
  type CategoryMarkupPreviewPdfSource,
  createCategoryMarkupPreviewPdfSnapshot,
  formatCategoryMarkupPreviewPdfDirection,
  formatCategoryMarkupPreviewPdfTimestamp,
  getCategoryMarkupPreviewPdfAvailability,
  getCategoryMarkupPreviewPdfFilename,
} from "./category-markup-preview-pdf";

function previewSource(
  overrides: Partial<CategoryMarkupPreviewPdfSource> = {},
): CategoryMarkupPreviewPdfSource {
  return {
    rows: [
      {
        id: "item-1",
        productName: "Galletas de chocolate",
        variantName: "Paquete grande",
        currentPrice: "2.40",
        newPrice: "3.17",
        direction: "higher",
      },
    ],
    eligibleCount: 1,
    skippedLockedCount: 2,
    skippedWithoutCostCount: 3,
    validationMessage: null,
    ...overrides,
  };
}

describe("category markup preview PDF snapshot", () => {
  it("copies the already-computed preview rows and summary without recalculating prices", () => {
    const generatedAt = new Date(2026, 7, 3, 14, 5);
    const preview = previewSource();
    const sourceRow = preview.rows[0];
    const snapshot = createCategoryMarkupPreviewPdfSnapshot({
      preview,
      category: "Chucherías",
      marginPercent: 37.5,
      generatedAt,
    });

    expect(snapshot).toMatchObject({
      category: "Chucherías",
      marginPercent: 37.5,
      affectedCount: 1,
      protectedCount: 2,
      missingCostCount: 3,
      rows: preview.rows,
    });
    expect(snapshot.rows).not.toBe(preview.rows);
    expect(snapshot.rows[0]).not.toBe(sourceRow);
    expect(snapshot.generatedAt).not.toBe(generatedAt);
    expect(snapshot.generatedAt.getTime()).toBe(generatedAt.getTime());
  });

  it("enables export only for a valid row-bearing preview with no active operation", () => {
    const preview = previewSource();

    expect(
      getCategoryMarkupPreviewPdfAvailability({
        preview,
        validationMessage: null,
        isApplying: false,
        isExporting: false,
      }),
    ).toEqual({ isAvailable: true, reason: null });

    expect(
      getCategoryMarkupPreviewPdfAvailability({
        preview: previewSource({ rows: [] }),
        validationMessage: null,
        isApplying: false,
        isExporting: false,
      }).isAvailable,
    ).toBe(false);
    expect(
      getCategoryMarkupPreviewPdfAvailability({
        preview,
        validationMessage: "Corrija la vista previa.",
        isApplying: false,
        isExporting: false,
      }).isAvailable,
    ).toBe(false);
    expect(
      getCategoryMarkupPreviewPdfAvailability({
        preview,
        validationMessage: null,
        isApplying: true,
        isExporting: false,
      }).isAvailable,
    ).toBe(false);
    expect(
      getCategoryMarkupPreviewPdfAvailability({
        preview,
        validationMessage: null,
        isApplying: false,
        isExporting: true,
      }).isAvailable,
    ).toBe(false);
  });

  it("formats every direction label and the generation timestamp in Spanish", () => {
    expect(
      ["higher", "lower", "unchanged", "new"].map((direction) =>
        formatCategoryMarkupPreviewPdfDirection(
          direction as CategoryMarkupPreviewPdfRow["direction"],
        ),
      ),
    ).toEqual(["Sube", "Baja", "Sin cambio", "Precio nuevo"]);
    expect(formatCategoryMarkupPreviewPdfTimestamp(new Date(2026, 7, 3, 14, 5))).toBe(
      "3 ago. 2026, 2:05 p. m.",
    );
  });

  it("creates a bounded ASCII filename for accents, punctuation, long, and empty categories", () => {
    const generatedAt = new Date(2026, 7, 3, 14, 5);

    expect(getCategoryMarkupPreviewPdfFilename("Chucherías / Niños!!!", generatedAt)).toBe(
      "vista-previa-margen-chucherias-ninos-2026-08-03.pdf",
    );
    expect(getCategoryMarkupPreviewPdfFilename("", generatedAt)).toBe(
      "vista-previa-margen-categoria-2026-08-03.pdf",
    );
    expect(getCategoryMarkupPreviewPdfFilename("🎁 中文", generatedAt)).toBe(
      "vista-previa-margen-categoria-2026-08-03.pdf",
    );

    const longFilename = getCategoryMarkupPreviewPdfFilename("Categoría ".repeat(30), generatedAt);
    const slug = longFilename.replace("vista-previa-margen-", "").replace("-2026-08-03.pdf", "");
    expect(slug.length).toBeLessThanOrEqual(60);
    expect(longFilename).toMatch(/^[a-z0-9-]+\.pdf$/);
  });
});
