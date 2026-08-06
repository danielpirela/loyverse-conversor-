import { z } from "zod";

import { parseOptionalUsdAmount } from "../../domain/pricing/money";
import type {
  CatalogItemView,
  CategoryMarkupBatchResult,
  ExchangeRateView,
  SyncItemOutcomeView,
  SyncProgress,
  SyncRunStatus,
  SyncSummary,
} from "../../shared/contracts";
import { ServerError } from "../errors";
import { getSupabaseAdmin } from "./client";
import type {
  Database,
  SyncRunStatus as DatabaseSyncRunStatus,
  Json,
  SyncItemOutcome,
} from "./database.types";

type CatalogItemRow = Database["public"]["Tables"]["catalog_items"]["Row"];
type ExchangeRateRow = Database["public"]["Tables"]["exchange_rates"]["Row"];
type SyncRunRow = Database["public"]["Tables"]["sync_runs"]["Row"];
type SyncRunItemRow = Database["public"]["Tables"]["sync_run_items"]["Row"];

function normalizeDatabaseUsdAmount(value: unknown): string | null {
  try {
    return parseOptionalUsdAmount(value)?.value ?? null;
  } catch {
    return null;
  }
}

const databaseUsdAmountSchema = z
  .union([z.string(), z.number().finite()])
  .transform(normalizeDatabaseUsdAmount)
  .pipe(z.string());

const categoryMarkupBatchSchema = z.object({
  updated_items: z.array(
    z.object({
      id: z.string().uuid(),
      product_name: z.string(),
      variant_name: z.string().nullable(),
      category: z.string(),
      usd_cost: databaseUsdAmountSchema,
      usd_price: databaseUsdAmountSchema,
      markup_percent: z.number(),
      category_markup_locked: z.boolean(),
      updated_at: z.string(),
    }),
  ),
  updated_count: z.number().int().nonnegative(),
  skipped_count: z.number().int().nonnegative(),
  skipped_locked_count: z.number().int().nonnegative(),
  skipped_without_cost_count: z.number().int().nonnegative(),
});

export interface CatalogItemRecord {
  id: string;
  loyverseItemId: string;
  loyverseVariantId: string;
  productName: string;
  variantName: string | null;
  usdCost: string | null;
  usdPrice: string | null;
  markupPercent: number | null;
  categoryMarkupLocked: boolean;
  loyverseMetadata: Json;
  updatedAt: string;
}

export interface ExchangeRateRecord {
  id: string;
  rateDate: string;
  usdToVes: string;
  source: string;
  notes: string | null;
  updatedAt: string;
}

export interface SyncRunRecord {
  id: string;
  idempotencyKey: string;
  status: DatabaseSyncRunStatus;
  rateDate: string;
  rateSnapshot: string;
  totalItems: number;
  readyItems: number;
  succeededItems: number;
  failedItems: number;
  skippedItems: number;
  lastRequestAt: string | null;
  createdAt: string;
}

export interface SyncRunItemRecord {
  id: string;
  syncRunId: string;
  catalogItemId: string;
  loyverseItemId: string;
  loyverseVariantId: string;
  productName: string;
  variantName: string | null;
  usdCost: string | null;
  usdPrice: string | null;
  vesCost: string | null;
  vesPrice: string | null;
  outcome: SyncItemOutcome;
  requestFingerprint: string | null;
  errorCode: string | null;
  errorMessage: string | null;
  startedAt: string | null;
}

export interface CatalogImportRecord {
  loyverseItemId: string;
  loyverseVariantId: string;
  productName: string;
  variantName: string | null;
  loyverseMetadata: Json;
  usdCost?: string | null;
  usdPrice?: string | null;
}

export interface CreateSyncRunInput {
  idempotencyKey: string;
  rateDate: string;
  rateSnapshot: string;
  totalItems: number;
  readyItems: number;
  skippedItems: number;
  requestContext: Json;
}

export interface CreateSyncRunItemInput {
  syncRunId: string;
  catalogItemId: string;
  loyverseItemId: string;
  loyverseVariantId: string;
  productName: string;
  variantName: string | null;
  usdCost: string | null;
  usdPrice: string | null;
  vesCost: string | null;
  vesPrice: string | null;
  outcome: SyncItemOutcome;
  requestContext: Json;
}

function databaseFailure(message: string): ServerError {
  return new ServerError("database_error", message, true);
}

function toCatalogItemRecord(row: CatalogItemRow): CatalogItemRecord {
  return {
    id: row.id,
    loyverseItemId: row.loyverse_item_id,
    loyverseVariantId: row.loyverse_variant_id,
    productName: row.product_name,
    variantName: row.variant_name,
    usdCost: normalizeDatabaseUsdAmount(row.usd_cost),
    usdPrice: normalizeDatabaseUsdAmount(row.usd_price),
    markupPercent: row.markup_percent,
    categoryMarkupLocked: row.category_markup_locked,
    loyverseMetadata: row.loyverse_metadata,
    updatedAt: row.updated_at,
  };
}

function toCatalogItemView(row: CatalogItemRow): CatalogItemView {
  const record = toCatalogItemRecord(row);
  const metadata = row.loyverse_metadata as Record<string, unknown> | null;

  return {
    id: record.id,
    loyverseItemId: record.loyverseItemId,
    productName: record.productName,
    variantName: record.variantName,
    category: typeof metadata?.category === "string" ? metadata.category : "Sin categoría",
    usdCost: record.usdCost,
    usdPrice: record.usdPrice,
    markupPercent: record.markupPercent,
    categoryMarkupLocked: record.categoryMarkupLocked,
    updatedAt: record.updatedAt,
  };
}

function toExchangeRateRecord(row: ExchangeRateRow): ExchangeRateRecord {
  return {
    id: row.id,
    rateDate: row.rate_date,
    usdToVes: row.usd_to_ves,
    source: row.source,
    notes: row.notes,
    updatedAt: row.updated_at,
  };
}

function toExchangeRateView(row: ExchangeRateRow): ExchangeRateView {
  return toExchangeRateRecord(row);
}

function toSyncRunRecord(row: SyncRunRow): SyncRunRecord {
  return {
    id: row.id,
    idempotencyKey: row.idempotency_key,
    status: row.status,
    rateDate: row.rate_date,
    rateSnapshot: row.rate_snapshot,
    totalItems: row.total_items,
    readyItems: row.ready_items,
    succeededItems: row.succeeded_items,
    failedItems: row.failed_items,
    skippedItems: row.skipped_items,
    lastRequestAt: row.last_request_at,
    createdAt: row.created_at,
  };
}

function toSyncRunItemRecord(row: SyncRunItemRow): SyncRunItemRecord {
  return {
    id: row.id,
    syncRunId: row.sync_run_id,
    catalogItemId: row.catalog_item_id,
    loyverseItemId: row.loyverse_item_id,
    loyverseVariantId: row.loyverse_variant_id,
    productName: row.product_name,
    variantName: row.variant_name,
    usdCost: row.usd_cost,
    usdPrice: row.usd_price,
    vesCost: row.ves_cost,
    vesPrice: row.ves_price,
    outcome: row.outcome,
    requestFingerprint: row.request_fingerprint,
    errorCode: row.error_code,
    errorMessage: row.error_message,
    startedAt: row.started_at,
  };
}

export async function listCatalogItems(): Promise<CatalogItemRecord[]> {
  const { data, error } = await getSupabaseAdmin()
    .from("catalog_items")
    .select()
    .order("product_name", { ascending: true })
    .order("variant_name", { ascending: true });

  if (error) {
    throw databaseFailure("No se pudo leer el catálogo local.");
  }

  return (data ?? []).map(toCatalogItemRecord);
}

export async function listCatalogItemViews(): Promise<CatalogItemView[]> {
  const { data, error } = await getSupabaseAdmin()
    .from("catalog_items")
    .select()
    .order("product_name", { ascending: true })
    .order("variant_name", { ascending: true });

  if (error) {
    throw databaseFailure("No se pudo leer el catálogo local.");
  }

  return (data ?? []).map(toCatalogItemView);
}

export async function getCatalogItemsByIds(ids: string[]): Promise<CatalogItemRecord[]> {
  if (ids.length === 0) {
    return [];
  }

  const { data, error } = await getSupabaseAdmin().from("catalog_items").select().in("id", ids);

  if (error) {
    throw databaseFailure("No se pudo preparar el catálogo para la sincronización.");
  }

  return (data ?? []).map(toCatalogItemRecord);
}

export async function updateCatalogUsdValues(input: {
  id: string;
  usdCost: string | null;
  usdPrice: string | null;
  markupPercent: number | null;
}): Promise<CatalogItemView> {
  const { data, error } = await getSupabaseAdmin()
    .from("catalog_items")
    .update({
      usd_cost: input.usdCost,
      usd_price: input.usdPrice,
      markup_percent: input.markupPercent,
    })
    .eq("id", input.id)
    .select()
    .maybeSingle();

  if (error) {
    throw databaseFailure("No se pudieron guardar los valores en USD.");
  }

  if (!data) {
    throw new ServerError("not_found", "El producto ya no existe en el catálogo.");
  }

  return toCatalogItemView(data);
}

export async function setCatalogCategoryMarkupLock(input: {
  id: string;
  locked: boolean;
}): Promise<CatalogItemView> {
  const { data, error } = await getSupabaseAdmin()
    .from("catalog_items")
    .update({ category_markup_locked: input.locked })
    .eq("id", input.id)
    .select()
    .maybeSingle();

  if (error) {
    throw databaseFailure("No se pudo actualizar la protección del producto.");
  }

  if (!data) {
    throw new ServerError("not_found", "El producto ya no existe en el catálogo.");
  }

  return toCatalogItemView(data);
}

export async function applyCategoryMarkup(input: {
  category: string;
  markupPercent: number;
}): Promise<CategoryMarkupBatchResult> {
  const { data, error } = await getSupabaseAdmin().rpc("apply_category_markup", {
    p_category: input.category,
    p_markup_percent: input.markupPercent,
  });

  if (error) {
    if (error.code === "PGRST202" || error.code === "42883") {
      throw new ServerError(
        "configuration_error",
        "La operación de margen por categoría no está disponible en la base de datos. Aplique la migración pendiente e inténtelo nuevamente.",
      );
    }

    throw databaseFailure(
      "No se pudo aplicar el margen por categoría. Revise los valores e inténtelo nuevamente.",
    );
  }

  const parsed = categoryMarkupBatchSchema.safeParse(data);
  if (!parsed.success) {
    throw databaseFailure("La base de datos devolvió un resultado de margen no válido.");
  }

  const batch = parsed.data;
  const hasDuplicateUpdatedItem =
    new Set(batch.updated_items.map((item) => item.id)).size !== batch.updated_items.length;
  if (
    batch.updated_count !== batch.updated_items.length ||
    batch.skipped_count !== batch.skipped_locked_count + batch.skipped_without_cost_count ||
    hasDuplicateUpdatedItem
  ) {
    throw databaseFailure("La base de datos devolvió un resumen de margen inconsistente.");
  }

  return {
    updatedItems: batch.updated_items.map((item) => ({
      id: item.id,
      productName: item.product_name,
      variantName: item.variant_name,
      category: item.category,
      usdCost: item.usd_cost,
      usdPrice: item.usd_price,
      markupPercent: item.markup_percent,
      categoryMarkupLocked: item.category_markup_locked,
      updatedAt: item.updated_at,
    })),
    updatedCount: batch.updated_count,
    skippedCount: batch.skipped_count,
    skippedLockedCount: batch.skipped_locked_count,
    skippedWithoutCostCount: batch.skipped_without_cost_count,
  };
}

export async function upsertImportedCatalogItems(records: CatalogImportRecord[]): Promise<void> {
  if (records.length === 0) {
    return;
  }

  const rows: Database["public"]["Tables"]["catalog_items"]["Insert"][] = records.map((record) => ({
    loyverse_item_id: record.loyverseItemId,
    loyverse_variant_id: record.loyverseVariantId,
    product_name: record.productName,
    variant_name: record.variantName,
    loyverse_metadata: record.loyverseMetadata,
  }));

  const { error } = await getSupabaseAdmin().from("catalog_items").upsert(rows, {
    onConflict: "loyverse_item_id,loyverse_variant_id",
    defaultToNull: false,
  });

  if (error) {
    throw databaseFailure("No se pudo guardar el catálogo importado.");
  }
}

export async function fillNullCatalogPrices(records: CatalogImportRecord[]): Promise<void> {
  const withPrices = records.filter((record) => record.usdCost != null || record.usdPrice != null);

  if (withPrices.length === 0) {
    return;
  }

  for (const record of withPrices) {
    if (record.usdCost != null) {
      const { error } = await getSupabaseAdmin()
        .from("catalog_items")
        .update({ usd_cost: record.usdCost })
        .eq("loyverse_item_id", record.loyverseItemId)
        .eq("loyverse_variant_id", record.loyverseVariantId)
        .is("usd_cost", null);

      if (error) {
        throw databaseFailure("No se pudo guardar el costo importado.");
      }
    }

    if (record.usdPrice != null) {
      const { error } = await getSupabaseAdmin()
        .from("catalog_items")
        .update({ usd_price: record.usdPrice })
        .eq("loyverse_item_id", record.loyverseItemId)
        .eq("loyverse_variant_id", record.loyverseVariantId)
        .is("usd_price", null);

      if (error) {
        throw databaseFailure("No se pudo guardar el precio importado.");
      }
    }
  }
}

export async function getLastSyncedValues(): Promise<
  Map<string, { usdCost: string; usdPrice: string }>
> {
  const { data: runs, error: runsError } = await getSupabaseAdmin()
    .from("sync_runs")
    .select("id, created_at")
    .in("status", ["completed", "completed_with_errors"])
    .order("created_at", { ascending: false });

  if (runsError) {
    throw databaseFailure("No se pudo consultar sincronizaciones anteriores.");
  }

  if (!runs || runs.length === 0) {
    return new Map();
  }

  const runIds = runs.map((r) => r.id);

  const { data: items, error: itemsError } = await getSupabaseAdmin()
    .from("sync_run_items")
    .select("catalog_item_id, usd_cost, usd_price, sync_run_id")
    .in("sync_run_id", runIds)
    .eq("outcome", "succeeded");

  if (itemsError) {
    throw databaseFailure("No se pudo consultar los valores de sincronizaciones anteriores.");
  }

  const runCreatedAt = new Map(runs.map((r) => [r.id, r.created_at]));
  const map = new Map<string, { usdCost: string; usdPrice: string; createdAt: string }>();

  for (const row of items ?? []) {
    const usdCost = normalizeDatabaseUsdAmount(row.usd_cost);
    const usdPrice = normalizeDatabaseUsdAmount(row.usd_price);
    if (usdCost === null || usdPrice === null) continue;

    const createdAt = runCreatedAt.get(row.sync_run_id) ?? "";
    const existing = map.get(row.catalog_item_id);

    if (!existing || createdAt > existing.createdAt) {
      map.set(row.catalog_item_id, {
        usdCost,
        usdPrice,
        createdAt,
      });
    }
  }

  const result = new Map<string, { usdCost: string; usdPrice: string }>();
  for (const [id, val] of map) {
    result.set(id, { usdCost: val.usdCost, usdPrice: val.usdPrice });
  }

  return result;
}

export async function getLastSyncSummary(): Promise<SyncSummary> {
  const lastRun = await findLastCompletedSyncRun();
  const succeededIds = await listAllSucceededCatalogItemIds();
  const lastSyncedValues = await getLastSyncedValues();

  const { data: catalogRows, error } = await getSupabaseAdmin()
    .from("catalog_items")
    .select("id, usd_cost, usd_price");

  if (error) {
    throw databaseFailure("No se pudo consultar el resumen de sincronización.");
  }

  let pendingVariants = 0;

  for (const row of catalogRows ?? []) {
    const currentCost = normalizeDatabaseUsdAmount(row.usd_cost);
    const currentPrice = normalizeDatabaseUsdAmount(row.usd_price);
    if (currentCost === null || currentPrice === null) {
      continue;
    }

    const lastValues = lastSyncedValues.get(row.id);
    if (!lastValues) {
      pendingVariants += 1;
      continue;
    }

    if (currentCost !== lastValues.usdCost || currentPrice !== lastValues.usdPrice) {
      pendingVariants += 1;
    }
  }

  return {
    lastRunAt: lastRun?.createdAt ?? null,
    lastRunRateSnapshot: lastRun?.rateSnapshot ?? null,
    publishedVariants: succeededIds.size,
    pendingVariants,
  };
}

export async function getLatestExchangeRate(): Promise<ExchangeRateRecord | null> {
  const { data, error } = await getSupabaseAdmin()
    .from("exchange_rates")
    .select()
    .order("rate_date", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    throw databaseFailure("No se pudo leer la tasa de cambio.");
  }

  return data ? toExchangeRateRecord(data) : null;
}

export async function getExchangeRateByDate(rateDate: string): Promise<ExchangeRateRecord | null> {
  const { data, error } = await getSupabaseAdmin()
    .from("exchange_rates")
    .select()
    .eq("rate_date", rateDate)
    .maybeSingle();

  if (error) {
    throw databaseFailure("No se pudo leer la tasa de cambio solicitada.");
  }

  return data ? toExchangeRateRecord(data) : null;
}

export async function upsertExchangeRate(input: {
  rateDate: string;
  usdToVes: string;
  source: string;
  notes: string | null;
}): Promise<ExchangeRateView> {
  const { data, error } = await getSupabaseAdmin()
    .from("exchange_rates")
    .upsert(
      {
        rate_date: input.rateDate,
        usd_to_ves: input.usdToVes,
        source: input.source,
        notes: input.notes,
      },
      { onConflict: "rate_date" },
    )
    .select()
    .single();

  if (error || !data) {
    throw databaseFailure("No se pudo guardar la tasa de cambio.");
  }

  return toExchangeRateView(data);
}

export async function findSyncRunByIdempotencyKey(
  idempotencyKey: string,
): Promise<SyncRunRecord | null> {
  const { data, error } = await getSupabaseAdmin()
    .from("sync_runs")
    .select()
    .eq("idempotency_key", idempotencyKey)
    .maybeSingle();

  if (error) {
    throw databaseFailure("No se pudo verificar la solicitud de sincronización.");
  }

  return data ? toSyncRunRecord(data) : null;
}

export async function findActiveSyncRun(): Promise<SyncRunRecord | null> {
  const { data, error } = await getSupabaseAdmin()
    .from("sync_runs")
    .select()
    .eq("status", "running")
    .maybeSingle();

  if (error) {
    throw databaseFailure("No se pudo verificar la sincronización activa.");
  }

  return data ? toSyncRunRecord(data) : null;
}

export async function findLastCompletedSyncRun(): Promise<SyncRunRecord | null> {
  const { data, error } = await getSupabaseAdmin()
    .from("sync_runs")
    .select()
    .in("status", ["completed", "completed_with_errors"])
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    throw databaseFailure("No se pudo consultar la última sincronización completada.");
  }

  return data ? toSyncRunRecord(data) : null;
}

export async function listAllSucceededCatalogItemIds(): Promise<Set<string>> {
  const { data, error } = await getSupabaseAdmin()
    .from("sync_run_items")
    .select("catalog_item_id")
    .eq("outcome", "succeeded");

  if (error) {
    throw databaseFailure("No se pudo consultar los elementos sincronizados.");
  }

  return new Set((data ?? []).map((row) => row.catalog_item_id));
}

export async function createSyncRun(input: CreateSyncRunInput): Promise<SyncRunRecord> {
  const { data, error } = await getSupabaseAdmin()
    .from("sync_runs")
    .insert({
      idempotency_key: input.idempotencyKey,
      rate_date: input.rateDate,
      rate_snapshot: input.rateSnapshot,
      total_items: input.totalItems,
      ready_items: input.readyItems,
      skipped_items: input.skippedItems,
      request_context: input.requestContext,
      status: "running",
    })
    .select()
    .single();

  if (error || !data) {
    throw databaseFailure("No se pudo crear el registro de auditoría de sincronización.");
  }

  return toSyncRunRecord(data);
}

export async function createSyncRunItems(inputs: CreateSyncRunItemInput[]): Promise<void> {
  const rows: Database["public"]["Tables"]["sync_run_items"]["Insert"][] = inputs.map((input) => ({
    sync_run_id: input.syncRunId,
    catalog_item_id: input.catalogItemId,
    loyverse_item_id: input.loyverseItemId,
    loyverse_variant_id: input.loyverseVariantId,
    product_name: input.productName,
    variant_name: input.variantName,
    usd_cost: input.usdCost,
    usd_price: input.usdPrice,
    ves_cost: input.vesCost,
    ves_price: input.vesPrice,
    outcome: input.outcome,
    request_context: input.requestContext,
  }));

  const { error } = await getSupabaseAdmin().from("sync_run_items").insert(rows);

  if (error) {
    throw databaseFailure("No se pudo crear el detalle de auditoría.");
  }
}

export async function getSyncRun(runId: string): Promise<SyncRunRecord> {
  const { data, error } = await getSupabaseAdmin()
    .from("sync_runs")
    .select()
    .eq("id", runId)
    .maybeSingle();

  if (error) {
    throw databaseFailure("No se pudo consultar la sincronización.");
  }

  if (!data) {
    throw new ServerError("not_found", "La sincronización solicitada no existe.");
  }

  return toSyncRunRecord(data);
}

export async function listSyncRunItems(runId: string): Promise<SyncRunItemRecord[]> {
  const { data, error } = await getSupabaseAdmin()
    .from("sync_run_items")
    .select()
    .eq("sync_run_id", runId)
    .order("created_at", { ascending: true });

  if (error) {
    throw databaseFailure("No se pudo leer el detalle de sincronización.");
  }

  return (data ?? []).map(toSyncRunItemRecord);
}

export async function claimNextPendingItemGroup(
  runId: string,
): Promise<SyncRunItemRecord[] | null> {
  const client = getSupabaseAdmin();
  const { data: candidate, error: candidateError } = await client
    .from("sync_run_items")
    .select("loyverse_item_id")
    .eq("sync_run_id", runId)
    .eq("outcome", "pending")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (candidateError) {
    throw databaseFailure("No se pudo preparar el siguiente producto.");
  }

  if (!candidate) {
    return null;
  }

  const { data, error } = await client
    .from("sync_run_items")
    .update({
      outcome: "processing",
      started_at: new Date().toISOString(),
    })
    .eq("sync_run_id", runId)
    .eq("loyverse_item_id", candidate.loyverse_item_id)
    .eq("outcome", "pending")
    .select();

  if (error) {
    throw databaseFailure("No se pudo reservar el siguiente producto.");
  }

  return (data ?? []).map(toSyncRunItemRecord);
}

export async function completeSyncRunItemGroup(input: {
  ids: string[];
  outcome: Extract<SyncItemOutcome, "succeeded" | "failed">;
  requestFingerprint: string | null;
  errorCode: string | null;
  errorMessage: string | null;
}): Promise<void> {
  if (input.ids.length === 0) {
    return;
  }

  const { error } = await getSupabaseAdmin()
    .from("sync_run_items")
    .update({
      outcome: input.outcome,
      request_fingerprint: input.requestFingerprint,
      error_code: input.errorCode,
      error_message: input.errorMessage,
      completed_at: new Date().toISOString(),
    })
    .in("id", input.ids);

  if (error) {
    throw databaseFailure("No se pudo guardar el resultado por producto.");
  }
}

export async function markRunRequestAttempt(runId: string): Promise<void> {
  const { error } = await getSupabaseAdmin()
    .from("sync_runs")
    .update({ last_request_at: new Date().toISOString() })
    .eq("id", runId);

  if (error) {
    throw databaseFailure("No se pudo registrar la solicitud a Loyverse.");
  }
}

export async function clearStaleSyncStepLock(
  runId: string,
  olderThanMilliseconds: number,
): Promise<void> {
  const cutoff = new Date(Date.now() - olderThanMilliseconds).toISOString();
  const { error } = await getSupabaseAdmin()
    .from("sync_runs")
    .update({
      step_lock_id: null,
      step_locked_at: null,
    })
    .eq("id", runId)
    .lt("step_locked_at", cutoff);

  if (error) {
    throw databaseFailure("No se pudo liberar el bloqueo de sincronización obsoleto.");
  }
}

export async function tryAcquireSyncStepLock(runId: string, lockId: string): Promise<boolean> {
  const { data, error } = await getSupabaseAdmin()
    .from("sync_runs")
    .update({
      step_lock_id: lockId,
      step_locked_at: new Date().toISOString(),
    })
    .eq("id", runId)
    .eq("status", "running")
    .is("step_lock_id", null)
    .select("id")
    .maybeSingle();

  if (error) {
    throw databaseFailure("No se pudo bloquear el paso de sincronización.");
  }

  return data !== null;
}

export async function releaseSyncStepLock(runId: string, lockId: string): Promise<void> {
  const { error } = await getSupabaseAdmin()
    .from("sync_runs")
    .update({
      step_lock_id: null,
      step_locked_at: null,
    })
    .eq("id", runId)
    .eq("step_lock_id", lockId);

  if (error) {
    throw databaseFailure("No se pudo liberar el bloqueo del paso de sincronización.");
  }
}

export async function failSyncRun(runId: string, message: string): Promise<void> {
  const { error } = await getSupabaseAdmin()
    .from("sync_runs")
    .update({
      status: "failed",
      error_summary: message,
      completed_at: new Date().toISOString(),
    })
    .eq("id", runId);

  if (error) {
    throw databaseFailure("No se pudo cerrar la sincronización incompleta.");
  }
}

export async function markStaleProcessingItems(
  runId: string,
  olderThanMilliseconds: number,
): Promise<void> {
  const cutoff = new Date(Date.now() - olderThanMilliseconds).toISOString();
  const { error } = await getSupabaseAdmin()
    .from("sync_run_items")
    .update({
      outcome: "failed",
      error_code: "UNKNOWN_REMOTE_STATE",
      error_message:
        "No se recibió una respuesta final. Revise el producto en Loyverse antes de volver a intentarlo.",
      completed_at: new Date().toISOString(),
    })
    .eq("sync_run_id", runId)
    .eq("outcome", "processing")
    .lt("started_at", cutoff);

  if (error) {
    throw databaseFailure("No se pudo resolver la solicitud interrumpida.");
  }
}

function toSyncItemOutcomeView(item: SyncRunItemRecord): SyncItemOutcomeView {
  return {
    catalogItemId: item.catalogItemId,
    productName: item.productName,
    variantName: item.variantName,
    outcome: item.outcome,
    message: item.errorMessage,
  };
}

function toSyncProgress(run: SyncRunRecord, items: SyncRunItemRecord[]): SyncProgress {
  const succeededItems = items.filter((item) => item.outcome === "succeeded").length;
  const failedItems = items.filter((item) => item.outcome === "failed").length;
  const skippedItems = items.filter((item) => item.outcome === "skipped").length;

  return {
    runId: run.id,
    status: run.status as SyncRunStatus,
    totalItems: items.length,
    readyItems: run.readyItems,
    processedReadyItems: succeededItems + failedItems,
    succeededItems,
    failedItems,
    skippedItems,
    outcomes: items.map(toSyncItemOutcomeView),
  };
}

export async function getSyncProgress(runId: string): Promise<SyncProgress> {
  const [run, items] = await Promise.all([getSyncRun(runId), listSyncRunItems(runId)]);
  return toSyncProgress(run, items);
}

export async function reconcileSyncRun(runId: string): Promise<SyncProgress> {
  const [run, items] = await Promise.all([getSyncRun(runId), listSyncRunItems(runId)]);
  const isFinished = items.every(
    (item) => item.outcome !== "pending" && item.outcome !== "processing",
  );

  if (!isFinished || run.status !== "running") {
    return toSyncProgress(run, items);
  }

  const succeededItems = items.filter((item) => item.outcome === "succeeded").length;
  const failedItems = items.filter((item) => item.outcome === "failed").length;
  const skippedItems = items.filter((item) => item.outcome === "skipped").length;
  const status: DatabaseSyncRunStatus = failedItems === 0 ? "completed" : "completed_with_errors";

  const { data, error } = await getSupabaseAdmin()
    .from("sync_runs")
    .update({
      status,
      succeeded_items: succeededItems,
      failed_items: failedItems,
      skipped_items: skippedItems,
      error_summary:
        failedItems > 0
          ? `${failedItems} registro(s) requieren revisión antes de volver a intentarlo.`
          : null,
      completed_at: new Date().toISOString(),
    })
    .eq("id", runId)
    .select()
    .single();

  if (error || !data) {
    throw databaseFailure("No se pudo cerrar el registro de auditoría de sincronización.");
  }

  return toSyncProgress(toSyncRunRecord(data), items);
}
