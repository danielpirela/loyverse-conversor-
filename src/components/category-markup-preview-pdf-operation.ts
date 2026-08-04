import {
  type CategoryMarkupPreviewPdfSnapshot,
  type CategoryMarkupPreviewPdfSource,
  createCategoryMarkupPreviewPdfSnapshot,
  getCategoryMarkupPreviewPdfAvailability,
} from "../domain/pricing/category-markup-preview-pdf";

export type CategoryMarkupPreviewPdfOperationPhase = "idle" | "exporting" | "success" | "error";

export interface CategoryMarkupPreviewPdfOperationState {
  phase: CategoryMarkupPreviewPdfOperationPhase;
  activeOperationId: number | null;
  nextOperationId: number;
}

interface BeginCategoryMarkupPreviewPdfOperationInput {
  preview: CategoryMarkupPreviewPdfSource;
  validationMessage: string | null;
  category: string;
  marginPercent: number;
  generatedAt: Date;
  isApplying: boolean;
}

export type BeginCategoryMarkupPreviewPdfOperationResult =
  | {
      started: true;
      state: CategoryMarkupPreviewPdfOperationState;
      operationId: number;
      snapshot: CategoryMarkupPreviewPdfSnapshot;
    }
  | {
      started: false;
      state: CategoryMarkupPreviewPdfOperationState;
      reason: string;
    };

interface CompleteCategoryMarkupPreviewPdfOperationResult {
  accepted: boolean;
  state: CategoryMarkupPreviewPdfOperationState;
}

export function createCategoryMarkupPreviewPdfOperationState(): CategoryMarkupPreviewPdfOperationState {
  return {
    phase: "idle",
    activeOperationId: null,
    nextOperationId: 1,
  };
}

export function resetCategoryMarkupPreviewPdfOperation(
  state: CategoryMarkupPreviewPdfOperationState,
): CategoryMarkupPreviewPdfOperationState {
  return {
    phase: "idle",
    activeOperationId: null,
    nextOperationId: state.nextOperationId,
  };
}

export function beginCategoryMarkupPreviewPdfOperation(
  state: CategoryMarkupPreviewPdfOperationState,
  input: BeginCategoryMarkupPreviewPdfOperationInput,
): BeginCategoryMarkupPreviewPdfOperationResult {
  const availability = getCategoryMarkupPreviewPdfAvailability({
    preview: input.preview,
    validationMessage: input.validationMessage,
    isApplying: input.isApplying,
    isExporting: state.activeOperationId !== null,
  });
  if (!availability.isAvailable) {
    return { started: false, state, reason: availability.reason };
  }

  const operationId = state.nextOperationId;
  const snapshot = createCategoryMarkupPreviewPdfSnapshot({
    preview: input.preview,
    category: input.category,
    marginPercent: input.marginPercent,
    generatedAt: input.generatedAt,
  });

  return {
    started: true,
    operationId,
    snapshot,
    state: {
      phase: "exporting",
      activeOperationId: operationId,
      nextOperationId: operationId + 1,
    },
  };
}

export function completeCategoryMarkupPreviewPdfOperation(
  state: CategoryMarkupPreviewPdfOperationState,
  operationId: number,
  outcome: "success" | "error",
): CompleteCategoryMarkupPreviewPdfOperationResult {
  if (state.activeOperationId !== operationId) {
    return { accepted: false, state };
  }

  return {
    accepted: true,
    state: {
      ...state,
      phase: outcome,
      activeOperationId: null,
    },
  };
}

export function shouldRestoreCategoryMarkupPreviewPdfFocus(
  state: CategoryMarkupPreviewPdfOperationState,
  context: {
    open: boolean;
    isPreviewStep: boolean;
    isExportAvailable: boolean;
    restorationRequested: boolean;
  },
): boolean {
  return (
    context.restorationRequested &&
    context.open &&
    context.isPreviewStep &&
    context.isExportAvailable &&
    state.activeOperationId === null &&
    (state.phase === "success" || state.phase === "error")
  );
}
