import type { CatalogItemView } from "../../shared/contracts";
import { parseOptionalUsdAmount } from "./money";

export const SHELF_LABELS_PER_PAGE = 40;

export interface ShelfLabelPdfDraft {
  readonly usdPrice: unknown;
}

export interface ShelfLabelPdfLabel {
  readonly id: string;
  readonly productName: string;
  readonly variantName: string | null;
  readonly usdPrice: string;
}

export interface ShelfLabelPdfSnapshot {
  readonly pages: readonly (readonly ShelfLabelPdfLabel[])[];
  readonly labelCount: number;
  readonly generatedAt: string;
  readonly includesUnsavedLocalChanges: boolean;
}

interface ShelfLabelPdfSource {
  items: readonly CatalogItemView[];
  drafts: Readonly<Record<string, ShelfLabelPdfDraft | undefined>>;
}

interface ShelfLabelPdfSnapshotInput extends ShelfLabelPdfSource {
  generatedAt: Date;
}

export type ShelfLabelPdfAvailability =
  | { isAvailable: true; reason: null; invalidPriceCount: 0 }
  | { isAvailable: false; reason: string; invalidPriceCount: number };

function normalizeEffectiveUsdPrice(value: unknown): string | null {
  try {
    return parseOptionalUsdAmount(value)?.value ?? null;
  } catch {
    return null;
  }
}

function getEffectiveUsdPrice(
  item: CatalogItemView,
  draft: ShelfLabelPdfDraft | undefined,
): string | null {
  return normalizeEffectiveUsdPrice(draft === undefined ? item.usdPrice : draft.usdPrice);
}

export function getShelfLabelPdfAvailability(
  source: ShelfLabelPdfSource,
): ShelfLabelPdfAvailability {
  if (source.items.length === 0) {
    return {
      isAvailable: false,
      reason: "Importe un catálogo antes de imprimir etiquetas.",
      invalidPriceCount: 0,
    };
  }

  const invalidPriceCount = source.items.reduce((count, item) => {
    return getEffectiveUsdPrice(item, source.drafts[item.id]) === null ? count + 1 : count;
  }, 0);

  if (invalidPriceCount === 1) {
    return {
      isAvailable: false,
      reason:
        "No se puede imprimir la etiqueta: 1 variante no tiene un precio USD válido. Corrija el precio antes de continuar.",
      invalidPriceCount,
    };
  }

  if (invalidPriceCount > 1) {
    return {
      isAvailable: false,
      reason: `No se pueden imprimir las etiquetas: ${invalidPriceCount} variantes no tienen un precio USD válido. Corrija los precios antes de continuar.`,
      invalidPriceCount,
    };
  }

  return { isAvailable: true, reason: null, invalidPriceCount: 0 };
}

export function hasUnsavedShelfLabelPdfPrices(source: ShelfLabelPdfSource): boolean {
  return source.items.some((item) => {
    const draft = source.drafts[item.id];
    return draft !== undefined && String(draft.usdPrice ?? "") !== String(item.usdPrice ?? "");
  });
}

export function paginateShelfLabelPdfLabels(
  labels: readonly ShelfLabelPdfLabel[],
  labelsPerPage = SHELF_LABELS_PER_PAGE,
): ShelfLabelPdfLabel[][] {
  if (!Number.isSafeInteger(labelsPerPage) || labelsPerPage < 1) {
    throw new RangeError("La cantidad de etiquetas por página debe ser un entero positivo.");
  }

  const pages: ShelfLabelPdfLabel[][] = [];
  for (let index = 0; index < labels.length; index += labelsPerPage) {
    pages.push(labels.slice(index, index + labelsPerPage));
  }

  return pages;
}

export function createShelfLabelPdfSnapshot(
  input: ShelfLabelPdfSnapshotInput,
): ShelfLabelPdfSnapshot {
  const availability = getShelfLabelPdfAvailability(input);
  if (!availability.isAvailable) {
    throw new RangeError(availability.reason);
  }
  if (Number.isNaN(input.generatedAt.getTime())) {
    throw new RangeError("La fecha de generación del PDF no es válida.");
  }

  const labels = input.items.map((item) => {
    const usdPrice = getEffectiveUsdPrice(item, input.drafts[item.id]);
    if (usdPrice === null) {
      throw new RangeError(`El precio USD de la variante ${item.id} no es válido.`);
    }

    return Object.freeze({
      id: item.id,
      productName: item.productName,
      variantName: item.variantName?.trim() || null,
      usdPrice,
    });
  });
  const pages = paginateShelfLabelPdfLabels(labels).map((page) => Object.freeze(page));

  return Object.freeze({
    pages: Object.freeze(pages),
    labelCount: labels.length,
    generatedAt: input.generatedAt.toISOString(),
    includesUnsavedLocalChanges: hasUnsavedShelfLabelPdfPrices(input),
  });
}

export function formatShelfLabelUsdPrice(value: string): string {
  const normalized = normalizeEffectiveUsdPrice(value);
  if (normalized === null) {
    throw new RangeError("El precio USD de la etiqueta no es válido.");
  }

  return `$${normalized}`;
}

export function getShelfLabelPriceFontSize(displayValue: string): number {
  return Math.max(14, 16 - Math.max(0, displayValue.length - 14));
}

export function getShelfLabelPdfFilename(generatedAt: Date | string): string {
  const date = typeof generatedAt === "string" ? new Date(generatedAt) : generatedAt;
  if (Number.isNaN(date.getTime())) {
    throw new RangeError("La fecha de generación del PDF no es válida.");
  }

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `etiquetas-precios-${year}-${month}-${day}.pdf`;
}
