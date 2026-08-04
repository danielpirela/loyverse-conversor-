const MAX_CATEGORY_SLUG_LENGTH = 60;

export type CategoryMarkupPreviewPdfDirection = "higher" | "lower" | "unchanged" | "new";

export interface CategoryMarkupPreviewPdfRow {
  id: string;
  productName: string;
  variantName: string | null;
  currentPrice: string | null;
  newPrice: string;
  direction: CategoryMarkupPreviewPdfDirection;
}

export interface CategoryMarkupPreviewPdfSource {
  rows: readonly CategoryMarkupPreviewPdfRow[];
  eligibleCount: number;
  skippedLockedCount: number;
  skippedWithoutCostCount: number;
  validationMessage: string | null;
}

export interface CategoryMarkupPreviewPdfSnapshot {
  rows: CategoryMarkupPreviewPdfRow[];
  category: string;
  marginPercent: number;
  affectedCount: number;
  protectedCount: number;
  missingCostCount: number;
  generatedAt: Date;
}

interface CategoryMarkupPreviewPdfSnapshotInput {
  preview: CategoryMarkupPreviewPdfSource;
  category: string;
  marginPercent: number;
  generatedAt: Date;
}

interface CategoryMarkupPreviewPdfAvailabilityInput {
  preview: CategoryMarkupPreviewPdfSource;
  validationMessage: string | null;
  isApplying: boolean;
  isExporting: boolean;
}

export type CategoryMarkupPreviewPdfAvailability =
  | { isAvailable: true; reason: null }
  | { isAvailable: false; reason: string };

export function createCategoryMarkupPreviewPdfSnapshot(
  input: CategoryMarkupPreviewPdfSnapshotInput,
): CategoryMarkupPreviewPdfSnapshot {
  if (!Number.isFinite(input.marginPercent)) {
    throw new RangeError("El margen de la vista previa no es válido.");
  }
  if (Number.isNaN(input.generatedAt.getTime())) {
    throw new RangeError("La fecha de generación del PDF no es válida.");
  }

  return {
    category: input.category,
    marginPercent: input.marginPercent,
    affectedCount: input.preview.eligibleCount,
    protectedCount: input.preview.skippedLockedCount,
    missingCostCount: input.preview.skippedWithoutCostCount,
    generatedAt: new Date(input.generatedAt.getTime()),
    rows: input.preview.rows.map((row) => ({ ...row })),
  };
}

export function getCategoryMarkupPreviewPdfAvailability(
  input: CategoryMarkupPreviewPdfAvailabilityInput,
): CategoryMarkupPreviewPdfAvailability {
  if (input.preview.rows.length === 0) {
    return {
      isAvailable: false,
      reason: "La vista previa debe tener precios antes de exportar el PDF.",
    };
  }

  if (input.validationMessage !== null) {
    return { isAvailable: false, reason: input.validationMessage };
  }

  if (input.isApplying || input.isExporting) {
    return {
      isAvailable: false,
      reason: "Espere a que finalice la operación en curso.",
    };
  }

  return { isAvailable: true, reason: null };
}

export function formatCategoryMarkupPreviewPdfDirection(
  direction: CategoryMarkupPreviewPdfDirection,
): string {
  switch (direction) {
    case "higher":
      return "Sube";
    case "lower":
      return "Baja";
    case "unchanged":
      return "Sin cambio";
    case "new":
      return "Precio nuevo";
  }
}

export function formatCategoryMarkupPreviewPdfUsd(value: string | null): string {
  return value === null ? "Sin precio válido" : `US$ ${value}`;
}

export function formatCategoryMarkupPreviewPdfMargin(value: number): string {
  return `${new Intl.NumberFormat("es-VE", { maximumFractionDigits: 2 }).format(value)} %`;
}

export function formatCategoryMarkupPreviewPdfTimestamp(value: Date): string {
  if (Number.isNaN(value.getTime())) {
    throw new RangeError("La fecha de generación del PDF no es válida.");
  }

  return new Intl.DateTimeFormat("es-VE", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(value);
}

export function getCategoryMarkupPreviewPdfFilename(category: string, generatedAt: Date): string {
  if (Number.isNaN(generatedAt.getTime())) {
    throw new RangeError("La fecha de generación del PDF no es válida.");
  }

  const normalizedSlug = category
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const categorySlug =
    normalizedSlug.slice(0, MAX_CATEGORY_SLUG_LENGTH).replace(/-+$/g, "") || "categoria";
  const year = generatedAt.getFullYear();
  const month = String(generatedAt.getMonth() + 1).padStart(2, "0");
  const day = String(generatedAt.getDate()).padStart(2, "0");

  return `vista-previa-margen-${categorySlug}-${year}-${month}-${day}.pdf`;
}
