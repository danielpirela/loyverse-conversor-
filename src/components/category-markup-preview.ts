import {
  calculateMarkupPrice,
  isValidMarginPercent,
  parseOptionalUsdAmount,
  parseUsdAmount,
} from "../domain/pricing/money";
import type { CatalogItemView } from "../shared/contracts";

export type CategoryMarkupStep = "edit" | "preview";

export interface CategoryMarkupModalState {
  step: CategoryMarkupStep;
  selectedCategory: string;
  percent: string;
}

export type CategoryMarkupModalAction =
  | { type: "select-category"; category: string }
  | { type: "change-percent"; percent: string }
  | { type: "show-preview" }
  | { type: "back" }
  | { type: "reset" };

export const initialCategoryMarkupModalState: CategoryMarkupModalState = {
  step: "edit",
  selectedCategory: "",
  percent: "",
};

export function categoryMarkupModalReducer(
  state: CategoryMarkupModalState,
  action: CategoryMarkupModalAction,
): CategoryMarkupModalState {
  switch (action.type) {
    case "select-category":
      return { ...state, step: "edit", selectedCategory: action.category };
    case "change-percent":
      return { ...state, step: "edit", percent: action.percent };
    case "show-preview":
      return { ...state, step: "preview" };
    case "back":
      return { ...state, step: "edit" };
    case "reset":
      return initialCategoryMarkupModalState;
  }
}

export type CategoryMarkupSubmitIntent =
  | { kind: "preview" }
  | { kind: "apply"; category: string; percent: number };

export function getCategoryMarkupSubmitIntent(
  state: CategoryMarkupModalState,
): CategoryMarkupSubmitIntent | null {
  const parsedPercent = Number(state.percent);
  if (
    state.selectedCategory.length === 0 ||
    state.percent.trim().length === 0 ||
    !isValidMarginPercent(parsedPercent)
  ) {
    return null;
  }

  return state.step === "edit"
    ? { kind: "preview" }
    : { kind: "apply", category: state.selectedCategory, percent: parsedPercent };
}

export type CategoryMarkupPriceDirection = "higher" | "lower" | "unchanged" | "new";

export interface CategoryMarkupPreviewRow {
  id: string;
  productName: string;
  variantName: string | null;
  currentPrice: string | null;
  newPrice: string;
  direction: CategoryMarkupPriceDirection;
}

export interface CategoryMarkupPreview {
  rows: CategoryMarkupPreviewRow[];
  eligibleCount: number;
  skippedLockedCount: number;
  skippedWithoutCostCount: number;
  validationMessage: string | null;
}

export function getCategoryMarkupEmptyStateMessage(preview: CategoryMarkupPreview): string | null {
  if (preview.eligibleCount > 0) {
    return null;
  }

  if (preview.skippedLockedCount === 0 && preview.skippedWithoutCostCount === 0) {
    return "No hay productos que coincidan con esta categoría.";
  }

  if (preview.skippedWithoutCostCount === 0) {
    return "Todos los productos de esta categoría están protegidos contra cambios por categoría.";
  }

  if (preview.skippedLockedCount === 0) {
    return "Ningún producto de esta categoría tiene un costo USD válido. Complete o corrija los costos antes de aplicar el margen.";
  }

  return `No hay productos elegibles: ${preview.skippedLockedCount} con protección y ${preview.skippedWithoutCostCount} con costo USD faltante o inválido.`;
}

export type CategoryMarkupSubmissionDecision =
  | { kind: "idle" }
  | { kind: "blocked"; message: string }
  | { kind: "preview" }
  | { kind: "apply"; category: string; percent: number };

interface CategoryMarkupSubmissionContext {
  isApplying: boolean;
  pendingEditMessage: string | null;
  preview: CategoryMarkupPreview;
}

export function getCategoryMarkupSubmissionDecision(
  state: CategoryMarkupModalState,
  context: CategoryMarkupSubmissionContext,
): CategoryMarkupSubmissionDecision {
  const intent = getCategoryMarkupSubmitIntent(state);
  if (intent === null || context.isApplying) {
    return { kind: "idle" };
  }

  if (context.pendingEditMessage !== null) {
    return { kind: "blocked", message: context.pendingEditMessage };
  }

  if (intent.kind === "preview") {
    return intent;
  }

  if (context.preview.validationMessage !== null) {
    return { kind: "blocked", message: context.preview.validationMessage };
  }

  if (context.preview.eligibleCount === 0) {
    return { kind: "idle" };
  }

  return intent;
}

function getCurrentPrice(value: string | null): ReturnType<typeof parseOptionalUsdAmount> {
  try {
    return parseOptionalUsdAmount(value);
  } catch {
    return null;
  }
}

export function createCategoryMarkupPreview(
  items: CatalogItemView[],
  category: string,
  percent: number,
): CategoryMarkupPreview {
  const rows: CategoryMarkupPreviewRow[] = [];
  let eligibleCount = 0;
  let skippedLockedCount = 0;
  let skippedWithoutCostCount = 0;
  let validationMessage: string | null = null;

  if (category.length === 0 || !isValidMarginPercent(percent)) {
    return {
      rows,
      eligibleCount,
      skippedLockedCount,
      skippedWithoutCostCount,
      validationMessage,
    };
  }

  for (const item of items) {
    if (item.category !== category) {
      continue;
    }

    if (item.categoryMarkupLocked) {
      skippedLockedCount += 1;
      continue;
    }

    let usdCost: ReturnType<typeof parseOptionalUsdAmount>;
    try {
      usdCost = parseOptionalUsdAmount(item.usdCost);
    } catch {
      usdCost = null;
    }

    if (usdCost === null) {
      skippedWithoutCostCount += 1;
      continue;
    }

    eligibleCount += 1;

    try {
      const newPrice = calculateMarkupPrice(usdCost.value, percent);
      const parsedNewPrice = parseUsdAmount(newPrice);
      const currentPrice = getCurrentPrice(item.usdPrice);
      let direction: CategoryMarkupPriceDirection = "new";

      if (currentPrice !== null) {
        direction = currentPrice.decimal.eq(parsedNewPrice.decimal)
          ? "unchanged"
          : currentPrice.decimal.lt(parsedNewPrice.decimal)
            ? "higher"
            : "lower";
      }

      rows.push({
        id: item.id,
        productName: item.productName,
        variantName: item.variantName,
        currentPrice: currentPrice?.value ?? null,
        newPrice,
        direction,
      });
    } catch {
      if (validationMessage === null) {
        const itemLabel = item.variantName
          ? `${item.productName} - ${item.variantName}`
          : item.productName;
        validationMessage = `El precio calculado para “${itemLabel}” supera el límite USD permitido. Reduzca el margen y vuelva a revisar.`;
      }
    }
  }

  return {
    rows,
    eligibleCount,
    skippedLockedCount,
    skippedWithoutCostCount,
    validationMessage,
  };
}
