import type { CatalogItemView, CategoryMarkupBatchResult } from "../shared/contracts";

export interface CatalogDraft {
  usdCost: string;
  usdPrice: string;
}

export type SyncStatusMarker = {
  tone: "ready" | "neutral" | "hold";
  label: string;
};

export function getSyncStatusMarker(
  syncDisabledReason: string | null,
  hasNoPendingVariants: boolean,
): SyncStatusMarker {
  if (syncDisabledReason === null) {
    return { tone: "ready", label: "Listo para revisar" };
  }

  if (hasNoPendingVariants) {
    return { tone: "neutral", label: "Sin cambios pendientes" };
  }

  return { tone: "hold", label: "Publicación retenida" };
}

export function getCatalogCounts(items: readonly CatalogItemView[]): {
  productCount: number;
  variantCount: number;
  completeVariantCount: number;
} {
  return {
    productCount: new Set(items.map((item) => item.loyverseItemId ?? item.productName)).size,
    variantCount: items.length,
    completeVariantCount: items.filter((item) => item.usdCost !== null && item.usdPrice !== null)
      .length,
  };
}

export function getCategoryMarkupNoUpdateMessage(result: CategoryMarkupBatchResult): string | null {
  if (result.updatedCount > 0) {
    return null;
  }

  if (result.skippedCount === 0) {
    return "No se encontraron variantes persistidas para esta categoría en la base de datos del servidor. Actualice el catálogo y vuelva a intentarlo.";
  }

  if (result.skippedLockedCount === result.skippedCount) {
    return `Todas las ${result.skippedCount} variantes coincidentes están protegidas del margen por categoría.`;
  }

  if (result.skippedWithoutCostCount === result.skippedCount) {
    return `Todas las ${result.skippedCount} variantes coincidentes no tienen un costo USD utilizable.`;
  }

  return `No se aplicó el margen: ${result.skippedLockedCount} variante(s) protegida(s) y ${result.skippedWithoutCostCount} sin costo USD utilizable.`;
}

export function mergeCategoryMarkupCatalogItems(
  items: readonly CatalogItemView[],
  updatedItems: readonly CatalogItemView[],
): CatalogItemView[] {
  const updatedById = new Map(updatedItems.map((item) => [item.id, item]));

  return items.map((item) => {
    const updatedItem = updatedById.get(item.id);
    return updatedItem ? { ...item, ...updatedItem } : item;
  });
}

export function mergeCategoryMarkupDrafts(
  drafts: Readonly<Record<string, CatalogDraft>>,
  updatedItems: readonly CatalogItemView[],
): Record<string, CatalogDraft> {
  const next = { ...drafts };

  for (const item of updatedItems) {
    next[item.id] = {
      usdCost: item.usdCost ?? "",
      usdPrice: item.usdPrice ?? "",
    };
  }

  return next;
}

export function mergeCategoryMarkupPercents(
  markupPercents: Readonly<Record<string, string>>,
  updatedItems: readonly CatalogItemView[],
): Record<string, string> {
  const next = { ...markupPercents };

  for (const item of updatedItems) {
    next[item.id] = item.markupPercent === null ? "" : String(item.markupPercent);
  }

  return next;
}

export function clearCategoryMarkupSaveErrors(
  itemSaveErrors: Readonly<Record<string, string>>,
  updatedItems: readonly CatalogItemView[],
): Record<string, string> {
  const next = { ...itemSaveErrors };

  for (const item of updatedItems) {
    delete next[item.id];
  }

  return next;
}
