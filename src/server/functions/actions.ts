import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { parseExchangeRate, parseOptionalUsdAmount } from "../../domain/pricing/money";
import type {
  ActionResult,
  CatalogImportSummary,
  CatalogItemView,
  CategoryMarkupBatchResult,
  DashboardData,
  ExchangeRateView,
  SyncProgress,
  SyncSummary,
} from "../../shared/contracts";
import { ServerError, toActionError } from "../errors";

const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

function validateCalendarDate(value: string): string {
  const date = new Date(`${value}T00:00:00.000Z`);

  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new ServerError("validation_error", "Ingrese una fecha válida.");
  }

  return value;
}

export const getDashboardData = createServerFn({ method: "GET" }).handler(
  async (): Promise<ActionResult<DashboardData>> => {
    try {
      const { findActiveSyncRun, getLastSyncSummary, getLatestExchangeRate, listCatalogItemViews } =
        await import("../supabase/repositories");
      const [catalogItems, rate, syncSummary, activeRun] = await Promise.all([
        listCatalogItemViews(),
        getLatestExchangeRate(),
        getLastSyncSummary(),
        findActiveSyncRun(),
      ]);

      return {
        ok: true,
        data: {
          catalogItems,
          exchangeRate: rate,
          syncSummary,
          staleSyncRunId: activeRun?.id ?? null,
        },
      };
    } catch (error) {
      return { ok: false, error: toActionError(error) };
    }
  },
);

export const getSyncSummary = createServerFn({ method: "POST" })
  .validator(z.object({}))
  .handler(async (): Promise<ActionResult<SyncSummary>> => {
    try {
      const { getLastSyncSummary } = await import("../supabase/repositories");
      return { ok: true, data: await getLastSyncSummary() };
    } catch (error) {
      return { ok: false, error: toActionError(error) };
    }
  });

export const saveCatalogUsdValues = createServerFn({ method: "POST" })
  .validator(
    z.object({
      id: z.string().uuid(),
      usdCost: z.string().trim().max(32).nullable(),
      usdPrice: z.string().trim().max(32).nullable(),
      markupPercent: z.number().finite().min(0).lt(100).nullable(),
    }),
  )
  .handler(async ({ data }): Promise<ActionResult<CatalogItemView>> => {
    try {
      const { updateCatalogUsdValues } = await import("../supabase/repositories");
      const result = await updateCatalogUsdValues({
        id: data.id,
        usdCost: parseOptionalUsdAmount(data.usdCost)?.value ?? null,
        usdPrice: parseOptionalUsdAmount(data.usdPrice)?.value ?? null,
        markupPercent: data.markupPercent,
      });

      return { ok: true, data: result };
    } catch (error) {
      return { ok: false, error: toActionError(error) };
    }
  });

export const setCatalogCategoryMarkupLock = createServerFn({ method: "POST" })
  .validator(
    z.object({
      id: z.string().uuid(),
      locked: z.boolean(),
    }),
  )
  .handler(async ({ data }): Promise<ActionResult<CatalogItemView>> => {
    try {
      const { setCatalogCategoryMarkupLock: setLock } = await import("../supabase/repositories");
      return { ok: true, data: await setLock(data) };
    } catch (error) {
      return { ok: false, error: toActionError(error) };
    }
  });

export const applyCategoryMarkup = createServerFn({ method: "POST" })
  .validator(
    z.object({
      category: z.string().max(500),
      markupPercent: z.number().finite().min(0).lt(100),
    }),
  )
  .handler(async ({ data }): Promise<ActionResult<CategoryMarkupBatchResult>> => {
    try {
      const { applyCategoryMarkup: apply } = await import("../supabase/repositories");
      return {
        ok: true,
        data: await apply({
          category: data.category,
          markupPercent: data.markupPercent,
        }),
      };
    } catch (error) {
      return { ok: false, error: toActionError(error) };
    }
  });

export const saveExchangeRate = createServerFn({ method: "POST" })
  .validator(
    z.object({
      rateDate: isoDateSchema,
      rate: z.string().trim().max(32),
      source: z.string().trim().min(1).max(80),
      notes: z.string().trim().max(500).nullable(),
    }),
  )
  .handler(async ({ data }): Promise<ActionResult<ExchangeRateView>> => {
    try {
      const { upsertExchangeRate } = await import("../supabase/repositories");
      const result = await upsertExchangeRate({
        rateDate: validateCalendarDate(data.rateDate),
        usdToVes: parseExchangeRate(data.rate).value,
        source: data.source,
        notes: data.notes,
      });

      return { ok: true, data: result };
    } catch (error) {
      return { ok: false, error: toActionError(error) };
    }
  });

export const importLoyverseCatalog = createServerFn({ method: "POST" })
  .validator(z.object({}))
  .handler(async (): Promise<ActionResult<CatalogImportSummary>> => {
    try {
      const [
        { importExistingLoyverseCatalog, selectChangedCatalogRecords },
        { upsertImportedCatalogItems, fillNullCatalogPrices, listCatalogItems },
      ] = await Promise.all([import("../loyverse/importer"), import("../supabase/repositories")]);
      const imported = await importExistingLoyverseCatalog();
      const existing = await listCatalogItems();
      const changedRecords = selectChangedCatalogRecords(imported.records, existing);
      await upsertImportedCatalogItems(changedRecords);
      await fillNullCatalogPrices(changedRecords);

      return {
        ok: true,
        data: {
          importedVariants: changedRecords.length,
          pagesRead: imported.pagesRead,
          skippedItemsWithoutVariants: imported.skippedItemsWithoutVariants,
        },
      };
    } catch (error) {
      return { ok: false, error: toActionError(error) };
    }
  });

export const abortSyncRun = createServerFn({ method: "POST" })
  .validator(z.object({ runId: z.string().uuid() }))
  .handler(async ({ data }): Promise<ActionResult<null>> => {
    try {
      const { failSyncRun } = await import("../supabase/repositories");
      await failSyncRun(data.runId, "Sincronización abortada por el usuario.");
      return { ok: true, data: null };
    } catch (error) {
      return { ok: false, error: toActionError(error) };
    }
  });

export const beginCatalogSync = createServerFn({ method: "POST" })
  .validator(
    z.object({
      rateDate: isoDateSchema,
      idempotencyKey: z.string().uuid(),
    }),
  )
  .handler(async ({ data }): Promise<ActionResult<SyncProgress>> => {
    try {
      const { beginCatalogSync: begin } = await import("../sync/service");
      const result = await begin({
        rateDate: validateCalendarDate(data.rateDate),
        idempotencyKey: data.idempotencyKey,
      });

      return { ok: true, data: result };
    } catch (error) {
      return { ok: false, error: toActionError(error) };
    }
  });

export const processNextCatalogSyncStep = createServerFn({ method: "POST" })
  .validator(z.object({ runId: z.string().uuid() }))
  .handler(async ({ data }): Promise<ActionResult<SyncProgress>> => {
    try {
      const { processNextCatalogSyncStep: processNext } = await import("../sync/service");
      const result = await processNext(data.runId);

      return { ok: true, data: result };
    } catch (error) {
      return { ok: false, error: toActionError(error) };
    }
  });
