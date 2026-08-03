import type { CatalogItemView } from "../../shared/contracts";
import {
  calculateMarginPercent,
  parseExchangeRate,
  parseOptionalUsdAmount,
  tryCalculateVesAmount,
} from "./money";

export const CATALOG_PDF_ROWS_PER_PAGE = 12;

export interface CatalogPdfDraft {
  usdCost: string;
  usdPrice: string;
}

export interface CatalogPdfRow {
  id: string;
  productName: string;
  variantName: string | null;
  category: string;
  usdCost: string | null;
  usdPrice: string | null;
  vesPrice: string | null;
  markupPercent: number | null;
}

export interface CatalogPdfSnapshot {
  rows: CatalogPdfRow[];
  exchangeRate: string;
  rateDate: string;
  generatedAt: Date;
  includesUnsavedLocalChanges: boolean;
}

export interface CatalogPdfSnapshotInput {
  items: readonly CatalogItemView[];
  drafts: Readonly<Record<string, CatalogPdfDraft>>;
  exchangeRate: string;
  rateDate: string;
  generatedAt: Date;
  includesUnsavedLocalChanges: boolean;
}

export type CatalogPdfExportAvailability =
  | { isAvailable: true; reason: null }
  | { isAvailable: false; reason: string };

export function normalizeCatalogPdfExchangeRate(value: unknown): string | null {
  if (typeof value !== "string" && (typeof value !== "number" || !Number.isFinite(value))) {
    return null;
  }

  try {
    return parseExchangeRate(String(value)).value;
  } catch {
    return null;
  }
}

function normalizeUsdValue(value: string | null): string | null {
  try {
    return parseOptionalUsdAmount(value)?.value ?? null;
  } catch {
    return null;
  }
}

export function getCatalogPdfExportAvailability(
  itemCount: number,
  previewRate: unknown,
): CatalogPdfExportAvailability {
  if (itemCount === 0) {
    return {
      isAvailable: false,
      reason: "Importe un catálogo antes de exportar el PDF.",
    };
  }

  if (normalizeCatalogPdfExchangeRate(previewRate) === null) {
    return {
      isAvailable: false,
      reason: "Ingrese una tasa BCV válida para exportar los precios en bolívares.",
    };
  }

  return { isAvailable: true, reason: null };
}

export function createCatalogPdfSnapshot(input: CatalogPdfSnapshotInput): CatalogPdfSnapshot {
  const exchangeRate = parseExchangeRate(input.exchangeRate).value;

  return {
    exchangeRate,
    rateDate: input.rateDate,
    generatedAt: input.generatedAt,
    includesUnsavedLocalChanges: input.includesUnsavedLocalChanges,
    rows: input.items.map((item) => {
      const draft = input.drafts[item.id];
      const usdCost = normalizeUsdValue(draft?.usdCost ?? item.usdCost);
      const usdPrice = normalizeUsdValue(draft?.usdPrice ?? item.usdPrice);

      return {
        id: item.id,
        productName: item.productName,
        variantName: item.variantName,
        category: item.category,
        usdCost,
        usdPrice,
        vesPrice: tryCalculateVesAmount(usdPrice, exchangeRate)?.value ?? null,
        markupPercent:
          usdCost !== null && usdPrice !== null ? calculateMarginPercent(usdCost, usdPrice) : null,
      };
    }),
  };
}

export function paginateCatalogPdfRows(
  rows: readonly CatalogPdfRow[],
  rowsPerPage = CATALOG_PDF_ROWS_PER_PAGE,
): CatalogPdfRow[][] {
  if (!Number.isSafeInteger(rowsPerPage) || rowsPerPage < 1) {
    throw new RangeError("La cantidad de filas por página debe ser un entero positivo.");
  }

  const pages: CatalogPdfRow[][] = [];
  for (let index = 0; index < rows.length; index += rowsPerPage) {
    pages.push(rows.slice(index, index + rowsPerPage));
  }

  return pages;
}

export function formatCatalogPdfUsdPrice(value: string | null): string {
  return value === null ? "Sin precio" : `US$ ${value}`;
}

export function formatCatalogPdfVesPrice(value: string | null): string {
  return value === null ? "Sin calcular" : `Bs. ${value}`;
}

export function formatCatalogPdfMarkup(value: number | null): string {
  return value === null ? "Sin calcular" : `${value.toFixed(2)} %`;
}

export function formatCatalogPdfTimestamp(value: Date): string {
  return new Intl.DateTimeFormat("es-VE", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(value);
}

export function getCatalogPdfFilename(generatedAt: Date): string {
  if (Number.isNaN(generatedAt.getTime())) {
    throw new RangeError("La fecha de generación del PDF no es válida.");
  }

  const year = generatedAt.getFullYear();
  const month = String(generatedAt.getMonth() + 1).padStart(2, "0");
  const day = String(generatedAt.getDate()).padStart(2, "0");

  return `catalogo-precios-${year}-${month}-${day}.pdf`;
}
