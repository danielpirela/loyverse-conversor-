export type ActionErrorCode =
  | "configuration_error"
  | "validation_error"
  | "not_found"
  | "database_error"
  | "loyverse_error"
  | "sync_in_progress"
  | "sync_error"
  | "unknown_error";

export interface ActionError {
  code: ActionErrorCode;
  message: string;
  retryable: boolean;
}

export type ActionResult<T> = { ok: true; data: T } | { ok: false; error: ActionError };

export interface CatalogItemView {
  id: string;
  loyverseItemId?: string;
  productName: string;
  variantName: string | null;
  category: string;
  usdCost: string | null;
  usdPrice: string | null;
  markupPercent: number | null;
  categoryMarkupLocked: boolean;
  updatedAt: string;
}

export interface CategoryMarkupBatchResult {
  updatedItems: CatalogItemView[];
  updatedCount: number;
  skippedCount: number;
  skippedLockedCount: number;
  skippedWithoutCostCount: number;
}

export interface ExchangeRateView {
  id: string;
  rateDate: string;
  usdToVes: string;
  source: string;
  notes: string | null;
  updatedAt: string;
}

export interface DashboardData {
  catalogItems: CatalogItemView[];
  exchangeRate: ExchangeRateView | null;
  syncSummary: SyncSummary | null;
  staleSyncRunId: string | null;
}

export interface CatalogImportSummary {
  importedVariants: number;
  skippedItemsWithoutVariants: number;
  pagesRead: number;
}

export type SyncRunStatus = "running" | "completed" | "completed_with_errors" | "failed";

export type SyncItemOutcome = "pending" | "processing" | "succeeded" | "failed" | "skipped";

export interface SyncItemOutcomeView {
  catalogItemId: string;
  productName: string;
  variantName: string | null;
  outcome: SyncItemOutcome;
  message: string | null;
}

export interface SyncSummary {
  lastRunAt: string | null;
  lastRunRateSnapshot: string | null;
  publishedVariants: number;
  pendingVariants: number;
}

export interface SyncProgress {
  runId: string;
  status: SyncRunStatus;
  totalItems: number;
  readyItems: number;
  processedReadyItems: number;
  succeededItems: number;
  failedItems: number;
  skippedItems: number;
  outcomes: SyncItemOutcomeView[];
}
