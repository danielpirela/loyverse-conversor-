export interface WorkflowTutorialActivityState {
  isImporting: boolean;
  isSavingRate: boolean;
  activeItemSaveCount: number;
  activeLockSaveCount: number;
  isCatalogPdfExporting: boolean;
  applyingCategoryMarkup: string | null;
  isCategoryMarkupDialogOpen: boolean;
  isSyncing: boolean;
  hasUnresolvedSyncRun: boolean;
  hasRunningSyncProgress: boolean;
  isSyncDialogOpen: boolean;
  hasActiveSyncRun: boolean;
}

export type WorkflowTutorialAvailability =
  | { isBlocked: false; message: null }
  | { isBlocked: true; message: string };

export function getWorkflowTutorialAvailability(
  state: WorkflowTutorialActivityState,
): WorkflowTutorialAvailability {
  if (state.isImporting) {
    return {
      isBlocked: true,
      message: "Espere a que termine la importación del catálogo para abrir la guía.",
    };
  }
  if (state.isSavingRate) {
    return {
      isBlocked: true,
      message: "Espere a que termine el guardado de la tasa para abrir la guía.",
    };
  }
  if (state.activeItemSaveCount > 0) {
    return {
      isBlocked: true,
      message: "Espere a que termine el guardado de valores en USD para abrir la guía.",
    };
  }
  if (state.activeLockSaveCount > 0) {
    return {
      isBlocked: true,
      message: "Espere a que termine el cambio de protección por categoría para abrir la guía.",
    };
  }
  if (state.isCatalogPdfExporting) {
    return {
      isBlocked: true,
      message: "Espere a que termine la exportación del catálogo para abrir la guía.",
    };
  }
  if (state.applyingCategoryMarkup !== null) {
    return {
      isBlocked: true,
      message: "Espere a que termine la aplicación del margen por categoría para abrir la guía.",
    };
  }
  if (state.isCategoryMarkupDialogOpen) {
    return {
      isBlocked: true,
      message: "Cierre el cuadro de margen por categoría antes de abrir la guía.",
    };
  }
  if (state.isSyncing) {
    return {
      isBlocked: true,
      message: "Espere a que termine la sincronización con Loyverse para abrir la guía.",
    };
  }
  if (state.hasUnresolvedSyncRun) {
    return {
      isBlocked: true,
      message:
        "Revise o resuelva la sincronización activa antes de abrir la guía. El resultado todavía no es terminal.",
    };
  }
  if (state.hasRunningSyncProgress) {
    return {
      isBlocked: true,
      message: "Espere a que termine la sincronización en curso para abrir la guía.",
    };
  }
  if (state.isSyncDialogOpen) {
    return {
      isBlocked: true,
      message: "Cierre el cuadro de sincronización antes de abrir la guía.",
    };
  }
  if (state.hasActiveSyncRun) {
    return {
      isBlocked: true,
      message: "Revise y resuelva la ejecución activa indicada en el panel antes de abrir la guía.",
    };
  }

  return { isBlocked: false, message: null };
}
