import { parseOptionalUsdAmount } from "../domain/pricing/money";
import type { CatalogItemView } from "../shared/contracts";
import { validateUsdAmount } from "../shared/validation";

export interface CatalogFilterDraft {
  usdCost?: unknown;
  usdPrice?: unknown;
}

interface CatalogFilterOptions {
  items: readonly CatalogItemView[];
  drafts: Readonly<Record<string, CatalogFilterDraft | undefined>>;
  searchQuery: string;
  selectedCategory: string;
  selectedState: string;
  isItemDirty: (item: CatalogItemView) => boolean;
}

export interface CatalogStateCounts {
  missing: number;
  withoutCost: number;
  unsaved: number;
  saved: number;
}

function getDraftValue(value: unknown): string {
  return value == null ? "" : String(value).trim();
}

export function hasNoUsdCost(value: unknown): boolean {
  if (value == null || (typeof value === "string" && value.trim().length === 0)) {
    return true;
  }

  if (
    (typeof value !== "string" && typeof value !== "number") ||
    validateUsdAmount(value) !== null
  ) {
    return false;
  }

  try {
    return parseOptionalUsdAmount(value)?.decimal.isZero() ?? true;
  } catch {
    return false;
  }
}

export function hasPositiveUsdCost(value: unknown): boolean {
  if (
    (typeof value !== "string" && typeof value !== "number") ||
    validateUsdAmount(value) !== null
  ) {
    return false;
  }

  try {
    return parseOptionalUsdAmount(value)?.decimal.gt(0) ?? false;
  } catch {
    return false;
  }
}

export function hasNoEffectiveUsdCost(
  item: CatalogItemView,
  draft: CatalogFilterDraft | undefined,
): boolean {
  return hasNoUsdCost(draft === undefined ? item.usdCost : draft.usdCost);
}

export function getCatalogStateCounts(
  items: readonly CatalogItemView[],
  drafts: Readonly<Record<string, CatalogFilterDraft | undefined>>,
  isItemDirty: (item: CatalogItemView) => boolean,
): CatalogStateCounts {
  let missing = 0;
  let withoutCost = 0;
  let unsaved = 0;
  let saved = 0;

  for (const item of items) {
    const draft = drafts[item.id];
    const cost = getDraftValue(draft?.usdCost);
    const price = getDraftValue(draft?.usdPrice);
    const hasValues = cost.length > 0 && price.length > 0;
    const dirty = isItemDirty(item);

    if (hasNoEffectiveUsdCost(item, draft)) {
      withoutCost++;
    }

    if (!hasValues) {
      missing++;
    } else if (dirty) {
      unsaved++;
    } else {
      saved++;
    }
  }

  return { missing, withoutCost, unsaved, saved };
}

export function filterCatalogItems({
  items,
  drafts,
  searchQuery,
  selectedCategory,
  selectedState,
  isItemDirty,
}: CatalogFilterOptions): CatalogItemView[] {
  const query = searchQuery.trim().toLowerCase();

  return items.filter((item) => {
    if (query.length > 0 && !item.productName.toLowerCase().includes(query)) {
      return false;
    }

    if (selectedCategory.length > 0 && item.category !== selectedCategory) {
      return false;
    }

    if (selectedState.length === 0) {
      return true;
    }

    const draft = drafts[item.id];
    if (selectedState === "without-cost") {
      return hasNoEffectiveUsdCost(item, draft);
    }

    const cost = getDraftValue(draft?.usdCost);
    const price = getDraftValue(draft?.usdPrice);
    const hasValues = cost.length > 0 && price.length > 0;
    const dirty = isItemDirty(item);

    if (selectedState === "missing-price") {
      return !hasValues;
    }

    if (selectedState === "unsaved") {
      return hasValues && dirty;
    }

    if (selectedState === "saved") {
      return hasValues && !dirty;
    }

    return true;
  });
}

export function getVisibleCatalogItems<T>(
  items: readonly T[],
  showAllItems: boolean,
  defaultLimit: number,
): readonly T[] {
  return showAllItems ? items : items.slice(0, defaultLimit);
}

export function getCatalogFilterEmptyState(
  searchQuery: string,
  selectedCategory: string,
  selectedState: string,
): string {
  if (searchQuery.trim().length > 0 || selectedCategory.length > 0) {
    return "Ningún producto coincide con los filtros actuales.";
  }

  if (selectedState === "without-cost") {
    return "No hay productos sin costo entre los productos visibles.";
  }

  return "No hay productos en el catálogo.";
}
