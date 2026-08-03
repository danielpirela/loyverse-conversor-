import { calculateVesAmount, PricingValidationError } from "../../domain/pricing/money";
import type { SyncProgress } from "../../shared/contracts";
import { ServerError } from "../errors";
import { createLoyverseGateway, LoyverseApiError, type LoyverseGateway } from "../loyverse/client";
import type { LoyverseItem } from "../loyverse/schemas";
import {
  buildLoyverseItemUpdate,
  LoyverseMappingError,
  type SyncableCatalogItem,
} from "../loyverse/mapping";
import type { Json } from "../supabase/database.types";
import {
  type CatalogItemRecord,
  type CreateSyncRunItemInput,
  claimNextPendingItemGroup,
  clearStaleSyncStepLock,
  completeSyncRunItemGroup,
  createSyncRun,
  createSyncRunItems,
  failSyncRun,
  findActiveSyncRun,
  findSyncRunByIdempotencyKey,
  getCatalogItemsByIds,
  getExchangeRateByDate,
  getSyncProgress,
  getSyncRun,
  listCatalogItems,
  markRunRequestAttempt,
  markStaleProcessingItems,
  reconcileSyncRun,
  releaseSyncStepLock,
  type SyncRunItemRecord,
  tryAcquireSyncStepLock,
} from "../supabase/repositories";

const LOYVERSE_REQUEST_INTERVAL_MS = 1_250;
const STALE_PROCESSING_AFTER_MS = 5 * 60 * 1_000;

interface PlannedSyncItem {
  catalogItem: CatalogItemRecord;
  outcome: "pending" | "skipped";
  vesCost: string | null;
  vesPrice: string | null;
}

interface SyncFailure {
  code: string;
  message: string;
}

function planCatalogItem(catalogItem: CatalogItemRecord, rateSnapshot: string): PlannedSyncItem {
  if (catalogItem.usdCost === null || catalogItem.usdPrice === null) {
    return {
      catalogItem,
      outcome: "skipped",
      vesCost: null,
      vesPrice: null,
    };
  }

  try {
    return {
      catalogItem,
      outcome: "pending",
      vesCost: calculateVesAmount(catalogItem.usdCost, rateSnapshot).value,
      vesPrice: calculateVesAmount(catalogItem.usdPrice, rateSnapshot).value,
    };
  } catch (error) {
    if (error instanceof PricingValidationError) {
      return {
        catalogItem,
        outcome: "skipped",
        vesCost: null,
        vesPrice: null,
      };
    }

    throw error;
  }
}

function toRunItemInput(runId: string, plan: PlannedSyncItem): CreateSyncRunItemInput {
  return {
    syncRunId: runId,
    catalogItemId: plan.catalogItem.id,
    loyverseItemId: plan.catalogItem.loyverseItemId,
    loyverseVariantId: plan.catalogItem.loyverseVariantId,
    productName: plan.catalogItem.productName,
    variantName: plan.catalogItem.variantName,
    usdCost: plan.catalogItem.usdCost,
    usdPrice: plan.catalogItem.usdPrice,
    vesCost: plan.vesCost,
    vesPrice: plan.vesPrice,
    outcome: plan.outcome,
    requestContext: {
      calculation_policy: "USD x BCV, VES rounded half-up to 2 decimals",
    },
  };
}

function toSyncableCatalogItems(
  claimedItems: SyncRunItemRecord[],
  catalogItems: CatalogItemRecord[],
): SyncableCatalogItem[] {
  const catalogById = new Map(catalogItems.map((catalogItem) => [catalogItem.id, catalogItem]));

  return claimedItems.map((claimedItem) => {
    const catalogItem = catalogById.get(claimedItem.catalogItemId);

    if (!catalogItem) {
      throw new LoyverseMappingError(
        "El producto local cambió durante la sincronización. Inicie una nueva ejecución.",
      );
    }

    if (claimedItem.vesCost === null || claimedItem.vesPrice === null) {
      throw new LoyverseMappingError(
        "El registro de auditoría no contiene el cálculo en VES requerido para la sincronización.",
      );
    }

    return {
      catalogItemId: catalogItem.id,
      loyverseItemId: claimedItem.loyverseItemId,
      loyverseVariantId: claimedItem.loyverseVariantId,
      loyverseMetadata: catalogItem.loyverseMetadata,
      vesCost: claimedItem.vesCost,
      vesPrice: claimedItem.vesPrice,
    };
  });
}

function describeFailure(error: unknown): SyncFailure {
  if (error instanceof LoyverseApiError) {
    return {
      code: error.status === null ? "LOYVERSE_NETWORK" : `LOYVERSE_HTTP_${error.status}`,
      message: error.unknownRemoteState
        ? "No se pudo confirmar el resultado de Loyverse. Revise el producto antes de volver a intentarlo."
        : error.message,
    };
  }

  if (error instanceof LoyverseMappingError) {
    return {
      code: "LOYVERSE_MAPPING_INVALID",
      message: error.message,
    };
  }

  if (error instanceof ServerError) {
    return {
      code: "SERVER_DEPENDENCY_ERROR",
      message: error.message,
    };
  }

  return {
    code: "SYNC_STEP_FAILED",
    message:
      "No se pudo sincronizar este producto. Puede volver a intentarlo en una nueva ejecución.",
  };
}

async function respectLoyversePacing(lastRequestAt: string | null): Promise<void> {
  if (!lastRequestAt) {
    return;
  }

  const elapsed = Date.now() - new Date(lastRequestAt).getTime();
  const waitFor = LOYVERSE_REQUEST_INTERVAL_MS - elapsed;

  if (waitFor > 0) {
    await new Promise<void>((resolve) => {
      setTimeout(resolve, waitFor);
    });
  }
}

export async function beginCatalogSync(input: {
  rateDate: string;
  idempotencyKey: string;
}): Promise<SyncProgress> {
  const { getLastSyncedValues, findLastCompletedSyncRun } = await import(
    "../supabase/repositories"
  );

  const previousRun = await findSyncRunByIdempotencyKey(input.idempotencyKey);
  if (previousRun) {
    return getSyncProgress(previousRun.id);
  }

  const activeRun = await findActiveSyncRun();
  if (activeRun) {
    throw new ServerError(
      "sync_in_progress",
      "Ya hay una sincronización activa. Espere a que termine antes de iniciar otra.",
      true,
    );
  }

  const rate = await getExchangeRateByDate(input.rateDate);
  if (!rate) {
    throw new ServerError(
      "validation_error",
      "Guarde una tasa BCV válida para esta fecha antes de sincronizar.",
    );
  }

  const catalogItems = await listCatalogItems();
  if (catalogItems.length === 0) {
    throw new ServerError("validation_error", "Importe el catálogo antes de sincronizar.");
  }

  const lastSyncedValues = await getLastSyncedValues();
  const lastCompletedRun = await findLastCompletedSyncRun();
  const rateChanged =
    lastCompletedRun !== null && lastCompletedRun.rateSnapshot !== rate.usdToVes;

  const plans = catalogItems.map((catalogItem) => {
    const plan = planCatalogItem(catalogItem, rate.usdToVes);

    if (plan.outcome !== "pending") {
      return plan;
    }

    if (rateChanged) {
      return plan;
    }

    const lastValues = lastSyncedValues.get(catalogItem.id);
    if (!lastValues) {
      return plan;
    }

    const currentCost = String(catalogItem.usdCost ?? "");
    const currentPrice = String(catalogItem.usdPrice ?? "");
    const lastCost = String(lastValues.usdCost ?? "");
    const lastPrice = String(lastValues.usdPrice ?? "");

    const costChanged = currentCost !== lastCost;
    const priceChanged = currentPrice !== lastPrice;

    if (!costChanged && !priceChanged) {
      return {
        catalogItem: plan.catalogItem,
        outcome: "skipped" as const,
        vesCost: plan.vesCost,
        vesPrice: plan.vesPrice,
      };
    }

    return plan;
  });

  const readyItems = plans.filter((plan) => plan.outcome === "pending");

  if (readyItems.length === 0) {
    throw new ServerError(
      "validation_error",
      "No hay productos con cambios pendientes para sincronizar. Todos los productos ya fueron sincronizados.",
    );
  }

  const requestContext: Json = {
    initiated_from: "pricing-dashboard",
    sequential_strategy: "one-loyverse-item-per-step",
    minimum_request_interval_ms: LOYVERSE_REQUEST_INTERVAL_MS,
  };
  const run = await createSyncRun({
    idempotencyKey: input.idempotencyKey,
    rateDate: rate.rateDate,
    rateSnapshot: rate.usdToVes,
    totalItems: plans.length,
    readyItems: readyItems.length,
    skippedItems: plans.length - readyItems.length,
    requestContext,
  });

  try {
    await createSyncRunItems(plans.map((plan) => toRunItemInput(run.id, plan)));
  } catch (error) {
    await failSyncRun(run.id, "No se pudo crear el detalle de auditoría de la sincronización.");
    throw error;
  }

  return getSyncProgress(run.id);
}

export async function processNextCatalogSyncStep(
  runId: string,
  gateway: LoyverseGateway = createLoyverseGateway(),
): Promise<SyncProgress> {
  await clearStaleSyncStepLock(runId, STALE_PROCESSING_AFTER_MS);
  const lockId = crypto.randomUUID();
  const hasStepLock = await tryAcquireSyncStepLock(runId, lockId);

  if (!hasStepLock) {
    return getSyncProgress(runId);
  }

  try {
    const run = await getSyncRun(runId);
    if (run.status !== "running") {
      return getSyncProgress(runId);
    }

    await markStaleProcessingItems(runId, STALE_PROCESSING_AFTER_MS);
    const recoveredProgress = await reconcileSyncRun(runId);
    if (recoveredProgress.status !== "running") {
      return recoveredProgress;
    }

    const claimedItems = await claimNextPendingItemGroup(runId);
    if (!claimedItems || claimedItems.length === 0) {
      return reconcileSyncRun(runId);
    }

    try {
      const catalogItems = await getCatalogItemsByIds(
        claimedItems.map((item) => item.catalogItemId),
      );
      const syncableItems = toSyncableCatalogItems(claimedItems, catalogItems);

      let currentItem: LoyverseItem | undefined;
      try {
        currentItem = await gateway.getItem(syncableItems[0].loyverseItemId);
      } catch {
        currentItem = undefined;
      }

      const update = buildLoyverseItemUpdate(syncableItems, currentItem);

      await respectLoyversePacing(run.lastRequestAt);
      await markRunRequestAttempt(runId);
      await gateway.updateItem(update.request);
      await completeSyncRunItemGroup({
        ids: claimedItems.map((item) => item.id),
        outcome: "succeeded",
        requestFingerprint: update.requestFingerprint,
        errorCode: null,
        errorMessage: null,
      });
    } catch (error) {
      const failure = describeFailure(error);
      await completeSyncRunItemGroup({
        ids: claimedItems.map((item) => item.id),
        outcome: "failed",
        requestFingerprint: null,
        errorCode: failure.code,
        errorMessage: failure.message,
      });
    }

    return reconcileSyncRun(runId);
  } finally {
    await releaseSyncStepLock(runId, lockId);
  }
}
