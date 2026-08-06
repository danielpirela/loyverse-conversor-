import { useEffect, useRef, useState } from "react";
import { sileo } from "sileo";

import {
  createCatalogPdfSnapshot,
  getCatalogPdfExportAvailability,
  normalizeCatalogPdfExchangeRate,
} from "../domain/pricing/catalog-pdf";
import {
  calculateMarginPercent,
  calculateMarkupPrice,
  formatDecimalForInput,
  hasUsableUsdAmount,
  isValidMarginPercent,
  parseExchangeRate,
} from "../domain/pricing/money";
import {
  createShelfLabelPdfSnapshot,
  getShelfLabelPdfAvailability,
  hasUnsavedShelfLabelPdfPrices,
} from "../domain/pricing/shelf-label-pdf";
import {
  abortSyncRun,
  applyCategoryMarkup,
  beginCatalogSync,
  getDashboardData,
  getSyncSummary,
  importLoyverseCatalog,
  processNextCatalogSyncStep,
  saveCatalogUsdValues,
  saveExchangeRate,
  setCatalogCategoryMarkupLock,
} from "../server/functions/actions";
import type {
  CatalogItemView,
  DashboardData,
  ExchangeRateView,
  SyncProgress,
} from "../shared/contracts";
import { CatalogTable } from "./catalog-table";
import { CategoryMarkupModal } from "./category-markup-modal";
import {
  beginTrackedOperation,
  createInFlightOperationTracker,
  finishTrackedOperation,
  getTrackedOperationCount,
  hasTrackedOperation,
} from "./in-flight-operation-tracker";
import { createPdfExportOperationCoordinator } from "./pdf-export-operation";
import {
  type CatalogDraft,
  clearCategoryMarkupSaveErrors,
  getCatalogCounts,
  getCatalogItemMarkupValue,
  getCategoryMarkupNoUpdateMessage,
  getCategoryMarkupPendingEditMessage,
  getSyncStatusMarker,
  isDraftDirty,
  mergeCategoryMarkupCatalogItems,
  mergeCategoryMarkupDrafts,
  mergeCategoryMarkupPercents,
} from "./pricing-dashboard-state";
import { RatePanel } from "./rate-panel";
import { SyncDialog } from "./sync-dialog";
import {
  createSyncRunGateState,
  hasUnresolvedSyncRun,
  reduceSyncRunGateState,
  type SyncRunGateEvent,
} from "./sync-run-gate-state";
import { getWorkflowTutorialAvailability } from "./workflow-tutorial-availability";
import {
  WORKFLOW_TUTORIAL_STEPS,
  type WorkflowTutorialStepId,
  type WorkflowTutorialTarget,
} from "./workflow-tutorial-content";
import { WorkflowTutorialDialog } from "./workflow-tutorial-dialog";
import { WorkflowTutorialEntry } from "./workflow-tutorial-entry";
import {
  createWorkflowTutorialRecord,
  getWorkflowTutorialManualOpenStep,
  readWorkflowTutorialRecord,
  resolveWorkflowTutorialStartup,
  type WorkflowTutorialRecord,
  type WorkflowTutorialStorage,
  workflowTutorialSessionGuard,
  writeWorkflowTutorialRecord,
} from "./workflow-tutorial-storage";
import { resolveFirstUsableWorkflowTutorialTarget } from "./workflow-tutorial-target";

type DashboardState =
  | { kind: "loading" }
  | { kind: "ready"; data: DashboardData }
  | { kind: "error"; message: string };

function todayForInput(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function toDrafts(items: CatalogItemView[]): Record<string, CatalogDraft> {
  return Object.fromEntries(
    items.map((item) => [
      item.id,
      {
        usdCost: item.usdCost != null ? String(item.usdCost) : "",
        usdPrice: item.usdPrice != null ? String(item.usdPrice) : "",
      },
    ]),
  );
}

function hasSavedRate(
  exchangeRate: ExchangeRateView | null,
  rateDate: string,
  rateValue: string,
): boolean {
  if (!exchangeRate || exchangeRate.rateDate !== rateDate) {
    return false;
  }

  try {
    return parseExchangeRate(rateValue).decimal.eq(String(exchangeRate.usdToVes));
  } catch {
    return false;
  }
}

function updateCatalogItem(data: DashboardData, updatedItem: CatalogItemView): DashboardData {
  return {
    ...data,
    catalogItems: data.catalogItems.map((item) =>
      item.id === updatedItem.id ? updatedItem : item,
    ),
  };
}

function updateCatalogItems(data: DashboardData, updatedItems: CatalogItemView[]): DashboardData {
  return {
    ...data,
    catalogItems: mergeCategoryMarkupCatalogItems(data.catalogItems, updatedItems),
  };
}

function getBrowserTutorialStorage(): WorkflowTutorialStorage | null {
  if (typeof window === "undefined") return null;

  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function getTutorialFocusTarget(target: HTMLElement): HTMLElement {
  if (target.matches("button, input, select, textarea, a[href], [tabindex]")) return target;

  return (
    target.querySelector<HTMLElement>("h1[id], h2[id], h3[id], [role='region'][aria-label]") ??
    target
  );
}

interface UsableTutorialTarget {
  target: HTMLElement;
  focusTarget: HTMLElement;
  needsTemporaryTabIndex: boolean;
}

function isTutorialElementVisible(element: HTMLElement): boolean {
  if (!element.isConnected || element.hidden) return false;

  const style = window.getComputedStyle(element);
  if (
    style.display === "none" ||
    style.visibility === "hidden" ||
    style.visibility === "collapse"
  ) {
    return false;
  }

  return Array.from(element.getClientRects()).some((rect) => rect.width > 0 && rect.height > 0);
}

function getUsableTutorialTarget(target: HTMLElement): UsableTutorialTarget | null {
  if (
    !isTutorialElementVisible(target) ||
    target.matches(":disabled, [aria-disabled='true'], [aria-hidden='true']")
  ) {
    return null;
  }

  const focusTarget = getTutorialFocusTarget(target);
  if (
    !isTutorialElementVisible(focusTarget) ||
    focusTarget.matches(":disabled, [aria-disabled='true'], [aria-hidden='true']")
  ) {
    return null;
  }

  const needsTemporaryTabIndex =
    !focusTarget.matches("button, input, select, textarea, a[href], [tabindex]") &&
    !focusTarget.hasAttribute("tabindex");

  return { target, focusTarget, needsTemporaryTabIndex };
}

export function PricingDashboard() {
  const [dashboard, setDashboard] = useState<DashboardState>({
    kind: "loading",
  });
  const [drafts, setDrafts] = useState<Record<string, CatalogDraft>>({});
  const [rateDate, setRateDate] = useState(todayForInput);
  const [rateValue, setRateValue] = useState("");
  const [rateSource, setRateSource] = useState("BCV");
  const [rateNotes, setRateNotes] = useState("");
  const [previewRate, setPreviewRate] = useState<string | null>(null);
  const [savingRate, setSavingRate] = useState(false);
  const [isPdfExporting, setIsPdfExporting] = useState(false);
  const [pdfExportError, setPdfExportError] = useState<string | null>(null);
  const [isShelfLabelPdfExporting, setIsShelfLabelPdfExporting] = useState(false);
  const [shelfLabelPdfError, setShelfLabelPdfError] = useState<string | null>(null);
  const [savingItemId, setSavingItemId] = useState<string | null>(null);
  const [savingLockItemId, setSavingLockItemId] = useState<string | null>(null);
  const [activeItemSaveCount, setActiveItemSaveCount] = useState(0);
  const [activeLockSaveCount, setActiveLockSaveCount] = useState(0);
  const [itemSaveErrors, setItemSaveErrors] = useState<Record<string, string>>({});
  const [isImporting, setIsImporting] = useState(false);
  const [isSyncDialogOpen, setIsSyncDialogOpen] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncProgress, setSyncProgress] = useState<SyncProgress | null>(null);
  const [syncRunGateState, setSyncRunGateState] = useState(createSyncRunGateState);
  const [markupPercents, setMarkupPercents] = useState<Record<string, string>>({});
  const [isCategoryMarkupOpen, setIsCategoryMarkupOpen] = useState(false);
  const [applyingCategoryMarkup, setApplyingCategoryMarkup] = useState<string | null>(null);
  const [categoryMarkupError, setCategoryMarkupError] = useState<string | null>(null);
  const [isTutorialOpen, setIsTutorialOpen] = useState(false);
  const [tutorialStepId, setTutorialStepId] = useState<WorkflowTutorialStepId>(
    WORKFLOW_TUTORIAL_STEPS[0].id,
  );
  const tutorialInitializedRef = useRef(false);
  const tutorialRecordRef = useRef<WorkflowTutorialRecord | null>(null);
  const itemSaveOperations = useRef(createInFlightOperationTracker());
  const lockSaveOperations = useRef(createInFlightOperationTracker());
  const pdfExportOperations = useRef(createPdfExportOperationCoordinator());
  const tutorialAvailability = getWorkflowTutorialAvailability({
    isImporting,
    isSavingRate: savingRate,
    activeItemSaveCount,
    activeLockSaveCount,
    isCatalogPdfExporting: isPdfExporting || isShelfLabelPdfExporting,
    applyingCategoryMarkup,
    isCategoryMarkupDialogOpen: isCategoryMarkupOpen,
    isSyncing,
    hasUnresolvedSyncRun: hasUnresolvedSyncRun(syncRunGateState),
    hasRunningSyncProgress: syncProgress?.status === "running",
    isSyncDialogOpen,
    hasActiveSyncRun: dashboard.kind === "ready" && dashboard.data.staleSyncRunId !== null,
  });

  function beginItemSaveOperation(itemId: string): boolean {
    if (!beginTrackedOperation(itemSaveOperations.current, itemId)) return false;
    setActiveItemSaveCount(getTrackedOperationCount(itemSaveOperations.current));
    return true;
  }

  function finishItemSaveOperation(itemId: string): void {
    finishTrackedOperation(itemSaveOperations.current, itemId);
    setActiveItemSaveCount(getTrackedOperationCount(itemSaveOperations.current));
  }

  function beginLockSaveOperation(itemId: string): boolean {
    if (!beginTrackedOperation(lockSaveOperations.current, itemId)) return false;
    setActiveLockSaveCount(getTrackedOperationCount(lockSaveOperations.current));
    return true;
  }

  function finishLockSaveOperation(itemId: string): void {
    finishTrackedOperation(lockSaveOperations.current, itemId);
    setActiveLockSaveCount(getTrackedOperationCount(lockSaveOperations.current));
  }

  function recordSyncRunGateEvent(event: SyncRunGateEvent): void {
    setSyncRunGateState((current) => reduceSyncRunGateState(current, event));
  }

  function observeSyncProgress(progress: SyncProgress): void {
    setSyncProgress(progress);
    recordSyncRunGateEvent({
      type: "progress-observed",
      runId: progress.runId,
      status: progress.status,
    });
  }

  function persistTutorialRecord(record: WorkflowTutorialRecord): void {
    tutorialRecordRef.current = record;
    writeWorkflowTutorialRecord(getBrowserTutorialStorage(), record);
  }

  function handleOpenTutorial(): void {
    if (tutorialAvailability.isBlocked) {
      sileo.info({
        title: "Guía disponible después",
        description: tutorialAvailability.message,
      });
      return;
    }

    const storedRecord =
      tutorialRecordRef.current ?? readWorkflowTutorialRecord(getBrowserTutorialStorage());
    const stepId = getWorkflowTutorialManualOpenStep(storedRecord);
    setTutorialStepId(stepId);
    persistTutorialRecord(createWorkflowTutorialRecord(stepId));
    setIsTutorialOpen(true);
  }

  function handleTutorialStepChange(stepId: WorkflowTutorialStepId): void {
    setTutorialStepId(stepId);
    persistTutorialRecord(createWorkflowTutorialRecord(stepId));
  }

  function handleCloseTutorial(): void {
    persistTutorialRecord(createWorkflowTutorialRecord(tutorialStepId));
    setIsTutorialOpen(false);
  }

  function handleCompleteTutorial(): void {
    persistTutorialRecord(createWorkflowTutorialRecord("recover-safely", "completed"));
    setIsTutorialOpen(false);
  }

  function handleLocateTutorialTarget(targetIds: readonly WorkflowTutorialTarget[]): string | null {
    const resolvedTarget = resolveFirstUsableWorkflowTutorialTarget(targetIds, (targetId) => {
      const target = document.querySelector<HTMLElement>(`[data-tutorial="${targetId}"]`);
      return target === null ? null : getUsableTutorialTarget(target);
    });
    if (resolvedTarget === null) {
      return "Esta sección no está disponible en el estado actual. Mantenga la guía abierta, cierre otros cuadros si corresponde y vuelva a intentarlo cuando el panel muestre esa sección.";
    }

    const { target, focusTarget, needsTemporaryTabIndex } = resolvedTarget.target;
    handleCloseTutorial();
    window.requestAnimationFrame(() => {
      if (needsTemporaryTabIndex) focusTarget.setAttribute("tabindex", "-1");

      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      target.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "center" });
      focusTarget.focus({ preventScroll: true });
      target.classList.add("tutorial-target-highlight");

      window.setTimeout(() => {
        target.classList.remove("tutorial-target-highlight");
        if (needsTemporaryTabIndex) focusTarget.removeAttribute("tabindex");
      }, 3200);
    });

    return null;
  }

  function applyDashboardData(data: DashboardData): void {
    setDashboard({ kind: "ready", data });
    recordSyncRunGateEvent({
      type: "dashboard-evidence",
      activeRunId: data.staleSyncRunId,
    });
    setDrafts(toDrafts(data.catalogItems));
    setItemSaveErrors({});
    setMarkupPercents(
      Object.fromEntries(
        data.catalogItems
          .map((item) => [item.id, getCatalogItemMarkupValue(item)] as const)
          .filter((entry) => entry[1].length > 0),
      ),
    );

    const currentDate = todayForInput();

    if (data.exchangeRate?.rateDate === currentDate) {
      setRateDate(data.exchangeRate.rateDate);
      setRateValue(formatDecimalForInput(data.exchangeRate.usdToVes));
      setRateSource(data.exchangeRate.source);
      setRateNotes(data.exchangeRate.notes ?? "");
      setPreviewRate(data.exchangeRate.usdToVes);
    } else {
      setRateDate(currentDate);
      setRateValue("");
      setRateSource(data.exchangeRate?.source ?? "BCV");
      setRateNotes("");
      setPreviewRate(null);
    }
  }

  async function refreshDashboard(): Promise<void> {
    const result = await getDashboardData();

    if (!result.ok) {
      setDashboard({ kind: "error", message: result.error.message });
      return;
    }

    applyDashboardData(result.data);
  }

  async function refreshSyncSummary(): Promise<void> {
    try {
      const result = await getSyncSummary({ data: {} });
      if (!result.ok) {
        setDashboard((current) =>
          current.kind === "ready"
            ? { kind: "ready", data: { ...current.data, syncSummary: null } }
            : current,
        );
        sileo.warning({ title: "Resumen sin actualizar", description: result.error.message });
        return;
      }

      setDashboard((current) =>
        current.kind === "ready"
          ? { kind: "ready", data: { ...current.data, syncSummary: result.data } }
          : current,
      );
    } catch {
      const message = "No se pudo actualizar el resumen de variantes. Recargue antes de publicar.";
      setDashboard((current) =>
        current.kind === "ready"
          ? { kind: "ready", data: { ...current.data, syncSummary: null } }
          : current,
      );
      sileo.warning({ title: "Resumen sin actualizar", description: message });
    }
  }

  useEffect(() => {
    let isCurrent = true;

    void getDashboardData().then((result) => {
      if (!isCurrent) {
        return;
      }

      if (!result.ok) {
        setDashboard({ kind: "error", message: result.error.message });
        return;
      }

      applyDashboardData(result.data);
    });

    return () => {
      isCurrent = false;
    };
  }, []);

  useEffect(() => {
    if (
      dashboard.kind !== "ready" ||
      tutorialInitializedRef.current ||
      tutorialAvailability.isBlocked
    ) {
      return;
    }

    tutorialInitializedRef.current = true;
    const record = readWorkflowTutorialRecord(getBrowserTutorialStorage());
    tutorialRecordRef.current = record;
    const startup = resolveWorkflowTutorialStartup(record, workflowTutorialSessionGuard);
    setTutorialStepId(startup.stepId);

    if (startup.shouldAutoOpen) {
      persistTutorialRecord(createWorkflowTutorialRecord(startup.stepId));
      setIsTutorialOpen(true);
    }
  }, [dashboard.kind, tutorialAvailability.isBlocked]);

  useEffect(() => {
    if (rateValue.trim().length === 0) {
      setPreviewRate(null);
      return;
    }

    try {
      setPreviewRate(parseExchangeRate(rateValue).value);
    } catch {
      setPreviewRate(null);
    }
  }, [rateValue]);

  const autoSaveTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const activeCategoryMarkup = useRef<string | null>(null);

  useEffect(() => {
    for (const itemId of Object.keys(drafts)) {
      const draft = drafts[itemId];
      if (!draft) {
        continue;
      }

      const costTrimmed = String(draft.usdCost).trim();
      const priceTrimmed = String(draft.usdPrice).trim();
      const savedItem =
        dashboard.kind === "ready"
          ? dashboard.data.catalogItems.find((item) => item.id === itemId)
          : undefined;
      const isDirty = savedItem ? isDraftDirty(savedItem, draft) : false;

      const isComplete = costTrimmed.length > 0 && priceTrimmed.length > 0;
      const categoryBatchIsActive =
        savedItem !== undefined && activeCategoryMarkup.current === savedItem.category;

      if (
        isComplete &&
        isDirty &&
        !hasTrackedOperation(itemSaveOperations.current, itemId) &&
        !categoryBatchIsActive
      ) {
        if (autoSaveTimers.current[itemId]) {
          clearTimeout(autoSaveTimers.current[itemId]);
        }

        const submittedMarkup = markupPercents[itemId] ?? "";
        autoSaveTimers.current[itemId] = setTimeout(() => {
          void (async () => {
            if (savedItem && activeCategoryMarkup.current === savedItem.category) {
              delete autoSaveTimers.current[itemId];
              return;
            }

            if (!beginItemSaveOperation(itemId)) {
              delete autoSaveTimers.current[itemId];
              return;
            }
            setSavingItemId(itemId);

            try {
              const result = await saveCatalogUsdValues({
                data: {
                  id: itemId,
                  usdCost: costTrimmed || null,
                  usdPrice: priceTrimmed || null,
                  markupPercent: submittedMarkup ? Number(submittedMarkup) : null,
                },
              });

              if (result.ok) {
                setDashboard((current) =>
                  current.kind === "ready"
                    ? {
                        kind: "ready",
                        data: updateCatalogItem(current.data, result.data),
                      }
                    : current,
                );
                setDrafts((current) => {
                  const currentDraft = current[itemId];
                  if (
                    !currentDraft ||
                    String(currentDraft.usdCost).trim() !== costTrimmed ||
                    String(currentDraft.usdPrice).trim() !== priceTrimmed
                  ) {
                    return current;
                  }

                  return {
                    ...current,
                    [itemId]: {
                      usdCost: result.data.usdCost != null ? String(result.data.usdCost) : "",
                      usdPrice: result.data.usdPrice != null ? String(result.data.usdPrice) : "",
                    },
                  };
                });
                setMarkupPercents((current) =>
                  (current[itemId] ?? "") === submittedMarkup
                    ? {
                        ...current,
                        [itemId]:
                          result.data.markupPercent === null
                            ? ""
                            : String(result.data.markupPercent),
                      }
                    : current,
                );
                await refreshSyncSummary();
              } else {
                setItemSaveErrors((current) => ({
                  ...current,
                  [itemId]: result.error.message,
                }));
              }
            } finally {
              finishItemSaveOperation(itemId);
              setSavingItemId((current) => (current === itemId ? null : current));
              delete autoSaveTimers.current[itemId];
            }
          })();
        }, 5000);
      } else {
        if (autoSaveTimers.current[itemId]) {
          clearTimeout(autoSaveTimers.current[itemId]);
          delete autoSaveTimers.current[itemId];
        }
      }
    }

    return () => {
      for (const timer of Object.values(autoSaveTimers.current)) {
        clearTimeout(timer);
      }
    };
  }, [drafts, dashboard, markupPercents, applyingCategoryMarkup, activeItemSaveCount]);

  async function handleSaveRate(): Promise<void> {
    setSavingRate(true);

    try {
      const parsed = parseExchangeRate(rateValue);
      setPreviewRate(parsed.value);
    } catch {
      setPreviewRate(null);
    }

    try {
      const result = await saveExchangeRate({
        data: {
          rateDate,
          rate: rateValue,
          source: rateSource,
          notes: rateNotes.trim() || null,
        },
      });

      if (!result.ok) {
        sileo.error({ title: "Error", description: result.error.message });
        return;
      }

      setRateValue(formatDecimalForInput(result.data.usdToVes));
      setPreviewRate(result.data.usdToVes);
      setDashboard((current) =>
        current.kind === "ready"
          ? {
              kind: "ready",
              data: { ...current.data, exchangeRate: result.data },
            }
          : current,
      );

      const completeVariantCount =
        dashboard.kind === "ready"
          ? getCatalogCounts(dashboard.data.catalogItems).completeVariantCount
          : 0;
      const lastRunRateSnapshot =
        dashboard.kind === "ready" ? dashboard.data.syncSummary?.lastRunRateSnapshot : null;

      if (completeVariantCount > 0 && lastRunRateSnapshot !== result.data.usdToVes) {
        sileo.warning({
          title: "Tasa actualizada",
          description: `La nueva tasa deja ${completeVariantCount} variante(s) pendientes de sincronizar con los precios VES recalculados.`,
        });
      } else {
        sileo.success({ title: "Completado", description: "Tasa diaria de BCV guardada." });
      }
    } finally {
      setSavingRate(false);
    }
  }

  async function handleExportCatalogPdf(): Promise<void> {
    if (dashboard.kind !== "ready") {
      return;
    }

    const availability = getCatalogPdfExportAvailability(
      dashboard.data.catalogItems.length,
      previewRate,
    );
    if (!availability.isAvailable) {
      setPdfExportError(availability.reason);
      return;
    }

    const exchangeRate = normalizeCatalogPdfExchangeRate(previewRate);
    if (exchangeRate === null) {
      setPdfExportError("Ingrese una tasa BCV válida para exportar los precios en bolívares.");
      return;
    }

    const hasUnsavedLocalChanges =
      dashboard.data.catalogItems.some((item) => isDraftDirty(item, drafts[item.id])) ||
      !hasSavedRate(dashboard.data.exchangeRate, rateDate, rateValue);

    await pdfExportOperations.current.run(async () => {
      setPdfExportError(null);
      setIsPdfExporting(true);

      try {
        const snapshot = createCatalogPdfSnapshot({
          items: dashboard.data.catalogItems,
          drafts,
          exchangeRate,
          rateDate,
          generatedAt: new Date(),
          includesUnsavedLocalChanges: hasUnsavedLocalChanges,
        });
        const { downloadCatalogPdf } = await import("./catalog-pdf-export");

        await downloadCatalogPdf(snapshot);
        sileo.success({
          title: "PDF preparado",
          description: `Se generó el catálogo completo con ${snapshot.rows.length} producto(s).`,
        });
      } catch {
        const message =
          "No se pudo generar el PDF del catálogo. Verifique que el navegador permita descargas e inténtelo de nuevo.";
        setPdfExportError(message);
        sileo.error({ title: "No se exportó el PDF", description: message });
      } finally {
        setIsPdfExporting(false);
      }
    });
  }

  async function handleExportShelfLabelPdf(): Promise<void> {
    if (dashboard.kind !== "ready") {
      return;
    }

    const source = { items: dashboard.data.catalogItems, drafts };
    const availability = getShelfLabelPdfAvailability(source);
    if (!availability.isAvailable) {
      setShelfLabelPdfError(availability.reason);
      return;
    }
    await pdfExportOperations.current.run(async () => {
      setShelfLabelPdfError(null);
      setIsShelfLabelPdfExporting(true);

      try {
        const snapshot = createShelfLabelPdfSnapshot({ ...source, generatedAt: new Date() });
        const { downloadShelfLabelPdf } = await import("./shelf-label-pdf-export");

        await downloadShelfLabelPdf(snapshot);
        sileo.success({
          title: "Etiquetas preparadas",
          description: snapshot.includesUnsavedLocalChanges
            ? `Se descargaron ${snapshot.labelCount} etiquetas con cambios locales aún no guardados.`
            : `Se descargaron ${snapshot.labelCount} etiquetas del catálogo completo.`,
        });
      } catch {
        const message =
          "No se pudo generar el PDF de etiquetas. Verifique que el navegador permita descargas e inténtelo de nuevo.";
        setShelfLabelPdfError(message);
        sileo.error({ title: "No se imprimieron las etiquetas", description: message });
      } finally {
        setIsShelfLabelPdfExporting(false);
      }
    });
  }

  function handleDraftChange(itemId: string, field: keyof CatalogDraft, value: string): void {
    clearItemSaveError(itemId);
    if (field === "usdPrice") {
      setShelfLabelPdfError(null);
    }
    setDrafts((current) => {
      const draft = current[itemId] ?? { usdCost: "", usdPrice: "" };
      const nextDraft = { ...draft, [field]: value };

      const cost = field === "usdCost" ? value : draft.usdCost;
      const price = field === "usdPrice" ? value : draft.usdPrice;
      const currentMarkup = markupPercents[itemId];

      if (cost.trim().length > 0 && price.trim().length > 0) {
        const margin = calculateMarginPercent(cost, price);
        if (margin !== null) {
          setMarkupPercents((prev) => ({ ...prev, [itemId]: String(margin) }));
        }
      } else if (field === "usdCost" && currentMarkup && cost.trim().length > 0) {
        const pct = Number(currentMarkup);
        if (!Number.isNaN(pct) && pct >= 0 && pct < 100) {
          nextDraft.usdPrice = calculateMarkupPrice(cost, pct);
        }
      }

      return { ...current, [itemId]: nextDraft };
    });
  }

  function clearItemSaveError(itemId: string): void {
    setItemSaveErrors((current) => {
      if (current[itemId] === undefined) {
        return current;
      }

      const next = { ...current };
      delete next[itemId];
      return next;
    });
  }

  async function handleSaveItem(itemId: string): Promise<void> {
    const draft = drafts[itemId];
    const item =
      dashboard.kind === "ready"
        ? dashboard.data.catalogItems.find((candidate) => candidate.id === itemId)
        : undefined;
    if (!draft || !item) {
      return;
    }

    if (activeCategoryMarkup.current === item.category) {
      sileo.warning({
        title: "Aplicación en curso",
        description: "Espere a que termine el margen por categoría antes de guardar este producto.",
      });
      return;
    }

    if (hasTrackedOperation(itemSaveOperations.current, itemId)) return;

    clearItemSaveError(itemId);
    const timer = autoSaveTimers.current[itemId];
    if (timer) {
      clearTimeout(timer);
      delete autoSaveTimers.current[itemId];
    }
    const submittedCost = String(draft.usdCost).trim();
    const submittedPrice = String(draft.usdPrice).trim();
    const submittedMarkup = markupPercents[itemId] ?? "";
    if (!beginItemSaveOperation(itemId)) return;
    setSavingItemId(itemId);

    try {
      const result = await saveCatalogUsdValues({
        data: {
          id: itemId,
          usdCost: submittedCost || null,
          usdPrice: submittedPrice || null,
          markupPercent: submittedMarkup ? Number(submittedMarkup) : null,
        },
      });

      if (!result.ok) {
        setItemSaveErrors((current) => ({
          ...current,
          [itemId]: result.error.message,
        }));
        return;
      }

      clearItemSaveError(itemId);
      setDashboard((current) =>
        current.kind === "ready"
          ? {
              kind: "ready",
              data: updateCatalogItem(current.data, result.data),
            }
          : current,
      );
      setDrafts((current) => {
        const currentDraft = current[itemId];
        if (
          !currentDraft ||
          String(currentDraft.usdCost).trim() !== submittedCost ||
          String(currentDraft.usdPrice).trim() !== submittedPrice
        ) {
          return current;
        }

        return {
          ...current,
          [itemId]: {
            usdCost: result.data.usdCost != null ? String(result.data.usdCost) : "",
            usdPrice: result.data.usdPrice != null ? String(result.data.usdPrice) : "",
          },
        };
      });
      setMarkupPercents((current) =>
        (current[itemId] ?? "") === submittedMarkup
          ? {
              ...current,
              [itemId]: result.data.markupPercent === null ? "" : String(result.data.markupPercent),
            }
          : current,
      );
      await refreshSyncSummary();
      sileo.success({ title: "Completado", description: "Valores de origen en USD guardados." });
    } finally {
      finishItemSaveOperation(itemId);
      setSavingItemId((current) => (current === itemId ? null : current));
    }
  }

  function handleApplyItemMarkup(itemId: string, percent: number): void {
    if (dashboard.kind !== "ready") return;

    const item = dashboard.data.catalogItems.find((i) => i.id === itemId);
    if (!item?.usdCost) {
      sileo.error({ title: "Error", description: "El producto no tiene costo en USD." });
      return;
    }

    if (activeCategoryMarkup.current === item.category) {
      sileo.warning({
        title: "Aplicación en curso",
        description:
          "Espere a que termine el margen por categoría antes de aplicar uno individual.",
      });
      return;
    }

    const price = calculateMarkupPrice(item.usdCost, percent);
    setDrafts((current) => ({
      ...current,
      [itemId]: {
        usdCost: current[itemId]?.usdCost ?? item.usdCost ?? "",
        usdPrice: price,
      },
    }));
    setItemSaveErrors((current) => {
      const next = { ...current };
      delete next[itemId];
      return next;
    });
  }

  function getCategoryMarkupPreviewBlockReason(category: string): string | null {
    if (dashboard.kind !== "ready") return null;

    return getCategoryMarkupPendingEditMessage(
      dashboard.data.catalogItems,
      category,
      drafts,
      markupPercents,
    );
  }

  async function handleApplyCategoryMarkup(category: string, percent: number): Promise<void> {
    if (dashboard.kind !== "ready") return;

    const itemsInCategory = dashboard.data.catalogItems.filter(
      (item) => item.category === category,
    );
    const eligibleItems = itemsInCategory.filter(
      (item) => !item.categoryMarkupLocked && hasUsableUsdAmount(item.usdCost),
    );

    if (!isValidMarginPercent(percent)) {
      const message = "Ingrese un margen mayor o igual a 0 y menor a 100.";
      setCategoryMarkupError(message);
      sileo.error({ title: "Margen no válido", description: message });
      return;
    }

    const pendingEditMessage = getCategoryMarkupPreviewBlockReason(category);
    if (pendingEditMessage !== null) {
      const message = pendingEditMessage;
      setCategoryMarkupError(message);
      sileo.error({ title: "Ediciones pendientes", description: message });
      return;
    }

    const savesInProgress = eligibleItems.filter((item) =>
      hasTrackedOperation(itemSaveOperations.current, item.id),
    ).length;
    if (savesInProgress > 0) {
      const message = `Espere a que terminen ${savesInProgress} guardado(s) manual(es) de esta categoría y vuelva a intentarlo.`;
      setCategoryMarkupError(message);
      sileo.warning({ title: "Guardado en curso", description: message });
      return;
    }

    activeCategoryMarkup.current = category;
    setApplyingCategoryMarkup(category);
    setCategoryMarkupError(null);

    for (const item of itemsInCategory) {
      const timer = autoSaveTimers.current[item.id];
      if (timer) {
        clearTimeout(timer);
        delete autoSaveTimers.current[item.id];
      }
    }

    try {
      const result = await applyCategoryMarkup({
        data: { category, markupPercent: percent },
      });

      if (!result.ok) {
        setCategoryMarkupError(result.error.message);
        sileo.error({ title: "No se aplicó el margen", description: result.error.message });
        return;
      }

      const noUpdateMessage = getCategoryMarkupNoUpdateMessage(result.data);
      if (noUpdateMessage) {
        setCategoryMarkupError(noUpdateMessage);
        sileo.error({ title: "No se aplicó el margen", description: noUpdateMessage });
        return;
      }

      setDashboard((current) =>
        current.kind === "ready"
          ? { kind: "ready", data: updateCatalogItems(current.data, result.data.updatedItems) }
          : current,
      );
      setDrafts((current) => mergeCategoryMarkupDrafts(current, result.data.updatedItems));
      setMarkupPercents((current) =>
        mergeCategoryMarkupPercents(current, result.data.updatedItems),
      );
      setItemSaveErrors((current) =>
        clearCategoryMarkupSaveErrors(current, result.data.updatedItems),
      );
      await refreshSyncSummary();
      setIsCategoryMarkupOpen(false);

      const skippedDescription = [
        `${result.data.skippedLockedCount} protegido(s)`,
        `${result.data.skippedWithoutCostCount} sin costo USD`,
      ].join("; ");
      const notification = {
        title: "Margen guardado",
        description: `${result.data.updatedCount} producto(s) actualizado(s) en "${category}". Omitidos: ${skippedDescription}.`,
      };
      sileo.success(notification);
    } catch {
      const message =
        "No se pudo guardar el margen por categoría. Revise la conexión e inténtelo nuevamente.";
      setCategoryMarkupError(message);
      sileo.error({ title: "No se aplicó el margen", description: message });
    } finally {
      activeCategoryMarkup.current = null;
      setApplyingCategoryMarkup(null);
    }
  }

  async function handleToggleCategoryMarkupLock(itemId: string): Promise<void> {
    if (dashboard.kind !== "ready") return;

    const item = dashboard.data.catalogItems.find((candidate) => candidate.id === itemId);
    if (!item) return;

    if (activeCategoryMarkup.current !== null) {
      sileo.warning({
        title: "Aplicación en curso",
        description: "Espere a que termine el margen por categoría antes de cambiar protecciones.",
      });
      return;
    }

    if (!beginLockSaveOperation(itemId)) return;

    setSavingLockItemId(itemId);
    try {
      const result = await setCatalogCategoryMarkupLock({
        data: { id: itemId, locked: !item.categoryMarkupLocked },
      });

      if (!result.ok) {
        sileo.error({ title: "No se cambió la protección", description: result.error.message });
        return;
      }

      setDashboard((current) =>
        current.kind === "ready"
          ? { kind: "ready", data: updateCatalogItem(current.data, result.data) }
          : current,
      );
      sileo.success({
        title: result.data.categoryMarkupLocked ? "Producto protegido" : "Protección retirada",
        description: result.data.categoryMarkupLocked
          ? "Los márgenes por categoría omitirán este producto. La edición manual sigue disponible."
          : "Los próximos márgenes por categoría podrán actualizar este producto.",
      });
    } finally {
      finishLockSaveOperation(itemId);
      setSavingLockItemId((current) => (current === itemId ? null : current));
    }
  }

  async function handleAbortStaleSync(): Promise<void> {
    if (!staleSyncRunId) return;
    sileo.info({ title: "Aviso", description: "Abortando sincronización anterior..." });

    const result = await abortSyncRun({ data: { runId: staleSyncRunId } });
    if (result.ok) {
      recordSyncRunGateEvent({ type: "abort-succeeded", runId: staleSyncRunId });
      await refreshDashboard();
      sileo.success({ title: "Completado", description: "Sincronización anterior abortada." });
    } else {
      sileo.error({ title: "Error", description: result.error.message });
    }
  }

  async function handleImportCatalog(): Promise<void> {
    setIsImporting(true);
    sileo.info({
      title: "Aviso",
      description:
        "Leyendo el catálogo de Loyverse. Se conservarán los valores locales guardados y podrán completarse valores que antes faltaban.",
    });

    try {
      const result = await importLoyverseCatalog({ data: {} });
      if (!result.ok) {
        sileo.error({ title: "Error", description: result.error.message });
        return;
      }

      await refreshDashboard();
      sileo.success({
        title: "Completado",
        description: `Se importaron ${result.data.importedVariants} variante(s) de ${result.data.pagesRead} página(s). Agregue valores en USD antes de sincronizar.`,
      });
    } finally {
      setIsImporting(false);
    }
  }

  async function handleConfirmSync(): Promise<void> {
    setIsSyncing(true);

    try {
      const start = await beginCatalogSync({
        data: {
          rateDate,
          idempotencyKey: crypto.randomUUID(),
        },
      });

      if (!start.ok) {
        setIsSyncing(false);
        if (start.error.message.includes("ya fueron sincronizados")) {
          setIsSyncDialogOpen(false);
          sileo.warning({
            title: "Sin cambios",
            description: "Todos los productos ya fueron sincronizados.",
          });
        } else {
          sileo.error({ title: "Error", description: start.error.message });
        }
        return;
      }

      let currentProgress = start.data;
      recordSyncRunGateEvent({ type: "run-began", runId: currentProgress.runId });
      observeSyncProgress(currentProgress);

      for (let step = 0; step <= currentProgress.readyItems; step += 1) {
        if (currentProgress.status !== "running") {
          break;
        }

        const next = await processNextCatalogSyncStep({
          data: { runId: currentProgress.runId },
        });

        if (!next.ok) {
          sileo.error({ title: "Error", description: next.error.message });
          return;
        }

        currentProgress = next.data;
        observeSyncProgress(currentProgress);
      }

      if (currentProgress.status === "running") {
        sileo.info({
          title: "Aviso",
          description:
            "La ejecución sigue en curso. Mantenga esta página abierta o actualícela más tarde para revisarla.",
        });
        return;
      }

      await refreshDashboard();
      if (currentProgress.status === "completed") {
        sileo.success({
          title: "Sincronización completada",
          description: "Todos los elementos listos se registraron correctamente.",
        });
      } else if (currentProgress.status === "completed_with_errors") {
        sileo.warning({
          title: "Sincronización con advertencias",
          description:
            "La sincronización finalizó con elementos que requieren revisión. Siga las indicaciones de reintento en el resultado.",
        });
      } else {
        sileo.error({
          title: "Error de sincronización",
          description: "La sincronización falló. Revise los resultados e inténtelo de nuevo.",
        });
      }
    } finally {
      setIsSyncing(false);
    }
  }

  if (dashboard.kind === "loading") {
    return (
      <main aria-busy="true" className="workspace-shell">
        <div className="workspace-frame loading-workspace">
          <header className="control-header">
            <div className="control-header__identity">
              <span aria-hidden="true" className="control-header__mark">
                FX
              </span>
              <div>
                <p className="control-header__kicker">Operaciones de Loyverse</p>
                <h1>Panel de precios de USD a VES</h1>
              </div>
            </div>
          </header>
          <p aria-live="polite" className="loading-status" role="status">
            Abriendo el espacio de trabajo local de precios y preparando el registro actual...
          </p>
          <div aria-hidden="true" className="operations-grid">
            <div className="skeleton-block skeleton-ledger">
              <div className="skeleton-line" />
              <div className="skeleton-line" />
              <div className="skeleton-line" />
              <div className="skeleton-line" />
              <div className="skeleton-line" />
            </div>
            <div className="skeleton-block skeleton-ledger">
              <div className="skeleton-line" />
              <div className="skeleton-line" />
              <div className="skeleton-line" />
              <div className="skeleton-line" />
              <div className="skeleton-line" />
              <div className="skeleton-line" />
            </div>
          </div>
        </div>
      </main>
    );
  }

  if (dashboard.kind === "error") {
    return (
      <>
        <main className="error-shell">
          <section className="error-docket" role="alert">
            <div className="error-docket__bar">Espacio de trabajo no disponible</div>
            <div className="error-docket__body">
              <h1>No se pudo cargar el registro local de precios</h1>
              <p>{dashboard.message}</p>
              <div className="error-docket__actions">
                <button
                  className="button button--primary"
                  type="button"
                  onClick={() => {
                    setDashboard({ kind: "loading" });
                    void refreshDashboard();
                  }}
                >
                  Reintentar
                </button>
                <WorkflowTutorialEntry
                  availability={tutorialAvailability}
                  className="button button--secondary button--with-icon"
                  descriptionId="error-tutorial-entry-status"
                  onOpen={handleOpenTutorial}
                />
              </div>
            </div>
          </section>
        </main>
        <WorkflowTutorialDialog
          open={isTutorialOpen}
          stepId={tutorialStepId}
          onStepChange={handleTutorialStepChange}
          onClose={handleCloseTutorial}
          onComplete={handleCompleteTutorial}
          onLocateTarget={handleLocateTutorialTarget}
        />
      </>
    );
  }

  const { catalogItems, exchangeRate } = dashboard.data;
  const staleSyncRunId = dashboard.data.staleSyncRunId;
  const rateIsSaved = hasSavedRate(exchangeRate, rateDate, rateValue);
  const catalogCounts = getCatalogCounts(catalogItems);
  const dirtyItemCount = catalogItems.filter((item) => isDraftDirty(item, drafts[item.id])).length;
  const completeUsdItemCount = catalogCounts.completeVariantCount;
  const syncSummary = dashboard.data.syncSummary;
  const rateChangeRequiresPublication =
    rateIsSaved &&
    exchangeRate !== null &&
    syncSummary !== null &&
    syncSummary.lastRunRateSnapshot !== exchangeRate.usdToVes;
  const pendingVariantCount =
    syncSummary === null
      ? null
      : rateChangeRequiresPublication
        ? completeUsdItemCount
        : syncSummary.pendingVariants;
  const publishedVariantCount = syncSummary?.publishedVariants ?? 0;
  const hasDirtyItems = dirtyItemCount > 0;
  const pdfExportAvailability = getCatalogPdfExportAvailability(catalogItems.length, previewRate);
  const pdfExportStatus = pdfExportError
    ? pdfExportError
    : isPdfExporting
      ? "Generando el catálogo completo. Espere a que el navegador prepare la descarga."
      : isShelfLabelPdfExporting
        ? "Espere a que finalice la generación de etiquetas."
        : !pdfExportAvailability.isAvailable
          ? pdfExportAvailability.reason
          : hasDirtyItems || !rateIsSaved
            ? "El PDF incluirá la vista previa actual, con cambios locales aún no guardados."
            : "El PDF incluirá el catálogo completo, sin filtros ni límites de la tabla.";
  const shelfLabelPdfSource = { items: catalogItems, drafts };
  const shelfLabelPdfAvailability = getShelfLabelPdfAvailability(shelfLabelPdfSource);
  const shelfLabelPdfIncludesUnsavedChanges = hasUnsavedShelfLabelPdfPrices(shelfLabelPdfSource);
  const shelfLabelPdfStatus = shelfLabelPdfError
    ? shelfLabelPdfError
    : isShelfLabelPdfExporting
      ? "Generando todas las etiquetas del catálogo. La descarga comenzará al finalizar."
      : isPdfExporting
        ? "Espere a que finalice la exportación del catálogo."
        : !shelfLabelPdfAvailability.isAvailable
          ? shelfLabelPdfAvailability.reason
          : shelfLabelPdfIncludesUnsavedChanges
            ? `Se descargarán ${catalogItems.length} etiquetas e incluirán cambios locales aún no guardados. Imprima en A4 al 100% (Tamaño real), sin “Ajustar”.`
            : `Se descargarán ${catalogItems.length} etiquetas del catálogo completo. Imprima en A4 al 100% (Tamaño real), sin “Ajustar”.`;
  const shelfLabelPdfStatusTone = shelfLabelPdfError
    ? "error"
    : !shelfLabelPdfAvailability.isAvailable
      ? "warning"
      : "default";
  const hasMissingUsdValues = catalogItems.some(
    (item) => item.usdCost === null || item.usdPrice === null,
  );
  const noPendingVariantsReason = "No hay variantes con cambios pendientes de publicar.";
  const syncDisabledReason =
    catalogItems.length === 0
      ? "Importe un catálogo antes de sincronizar."
      : !rateIsSaved
        ? "Guarde la tasa para esta fecha antes de sincronizar."
        : hasDirtyItems
          ? "Guarde todos los valores en USD editados antes de sincronizar."
          : hasMissingUsdValues
            ? "Complete el costo y el precio en USD de cada elemento antes de sincronizar."
            : syncSummary === null
              ? "No se pudo actualizar el resumen de variantes. Recargue antes de publicar."
              : pendingVariantCount === 0
                ? noPendingVariantsReason
                : null;
  const syncStatusMarker = getSyncStatusMarker(
    syncDisabledReason,
    syncDisabledReason === noPendingVariantsReason,
  );
  const readyItems = pendingVariantCount ?? 0;
  const postReadyItems = syncDisabledReason === null ? readyItems : 0;
  const postStatus = isSyncing
    ? "La sincronización se ejecuta de forma secuencial."
    : (syncDisabledReason ?? `${readyItems} variantes pendientes de publicar.`);

  return (
    <main className="workspace-shell">
      <div className="workspace-frame">
        <header className="control-header" data-tutorial="workflow-overview">
          <div className="control-header__identity">
            <span aria-hidden="true" className="control-header__mark">
              FX
            </span>
            <div>
              <p className="control-header__kicker">Operaciones de Loyverse</p>
              <h1>Panel de precios de USD a VES</h1>
              <p className="control-header__summary">
                Controle los valores de origen guardados, el cálculo diario de BCV y la publicación
                secuencial explícita desde una sola hoja de trabajo local.
              </p>
            </div>
          </div>
          <div className="control-header__tools">
            <WorkflowTutorialEntry
              availability={tutorialAvailability}
              className="button button--secondary button--with-icon control-header__guide"
              descriptionId="header-tutorial-entry-status"
              onOpen={handleOpenTutorial}
            />
            <dl className="control-header__meta">
              <div>
                <dt>Hoja de trabajo</dt>
                <dd>USD / VES</dd>
              </div>
              <div>
                <dt>Modo de publicación</dt>
                <dd>Secuencial</dd>
              </div>
            </dl>
          </div>
        </header>

        {staleSyncRunId ? (
          <div className="stale-sync-banner" data-tutorial="stale-sync-warning" role="alert">
            <div className="stale-sync-banner__body">
              <span className="stale-sync-banner__icon" aria-hidden="true">
                ⚠
              </span>
              <div>
                <p className="stale-sync-banner__title">Sincronización interrumpida</p>
                <p className="stale-sync-banner__text">
                  Hay una sincronización activa que no se completó. Puede haber quedado trabada por
                  un cierre de página o un error.
                </p>
              </div>
            </div>
            <button
              className="button button--secondary stale-sync-banner__action"
              type="button"
              onClick={() => {
                void handleAbortStaleSync();
              }}
            >
              Abortar y liberar
            </button>
          </div>
        ) : null}

        <div className="operations-grid">
          <aside className="rate-rail">
            <div className="rate-rail__sticky">
              <RatePanel
                rateDate={rateDate}
                rateValue={rateValue}
                source={rateSource}
                notes={rateNotes}
                previewRate={previewRate}
                savedRate={exchangeRate?.rateDate === rateDate ? exchangeRate : null}
                isCurrentRateSaved={rateIsSaved}
                isSaving={savingRate}
                isPdfExporting={isPdfExporting}
                canExportPdf={pdfExportAvailability.isAvailable && !isShelfLabelPdfExporting}
                pdfExportStatus={pdfExportStatus}
                hasPdfExportError={pdfExportError !== null}
                onRateDateChange={setRateDate}
                onRateValueChange={setRateValue}
                onSourceChange={setRateSource}
                onNotesChange={setRateNotes}
                onSave={() => {
                  void handleSaveRate();
                }}
                onExportPdf={() => {
                  void handleExportCatalogPdf();
                }}
              />
            </div>
          </aside>

          <div className="catalog-column">
            <CatalogTable
              items={catalogItems}
              drafts={drafts}
              previewRate={previewRate}
              hasSavedRate={rateIsSaved}
              savingItemId={savingItemId}
              savingLockItemId={savingLockItemId}
              saveErrorsByItemId={itemSaveErrors}
              markupPercents={markupPercents}
              isItemDirty={(item) => isDraftDirty(item, drafts[item.id])}
              onDraftChange={handleDraftChange}
              onMarkupPercentChange={(itemId, value) => {
                setMarkupPercents((current) => ({ ...current, [itemId]: value }));
              }}
              onApplyItemMarkup={handleApplyItemMarkup}
              onToggleCategoryMarkupLock={(itemId) => {
                void handleToggleCategoryMarkupLock(itemId);
              }}
              onSave={(itemId) => {
                void handleSaveItem(itemId);
              }}
              onImport={() => {
                void handleImportCatalog();
              }}
              onOpenCategoryMarkup={() => {
                setCategoryMarkupError(null);
                setIsCategoryMarkupOpen(true);
              }}
              canExportShelfLabels={shelfLabelPdfAvailability.isAvailable && !isPdfExporting}
              isShelfLabelPdfExporting={isShelfLabelPdfExporting}
              shelfLabelPdfStatus={shelfLabelPdfStatus}
              shelfLabelPdfStatusTone={shelfLabelPdfStatusTone}
              onExportShelfLabels={() => {
                void handleExportShelfLabelPdf();
              }}
              applyingCategoryMarkup={applyingCategoryMarkup}
              isImporting={isImporting}
            />

            <section
              aria-labelledby="review-title"
              className="ledger-panel review-panel"
              data-tutorial="readiness-review"
            >
              <header className="ledger-panel__header">
                <div className="section-heading">
                  <span aria-hidden="true" className="section-number">
                    03
                  </span>
                  <div>
                    <p className="section-kicker">Revisar y publicar</p>
                    <h2 id="review-title">Registro de sincronización</h2>
                    <p className="section-description">
                      Revise cada requisito antes de abrir el paso de confirmación protegido.
                    </p>
                  </div>
                </div>
                <span className={`status-marker status-marker--${syncStatusMarker.tone}`}>
                  {syncStatusMarker.label}
                </span>
              </header>

              <div className="review-panel__body">
                <dl className="readiness-register">
                  <div className="readiness-row">
                    <dt>
                      Tasa diaria
                      <span>Guardada para la fecha y el valor seleccionados</span>
                    </dt>
                    <dd>{rateIsSaved ? "1 / 1" : "0 / 1"}</dd>
                  </div>
                  <div className="readiness-row">
                    <dt>
                      Variantes del catálogo
                      <span>{catalogCounts.productCount} productos distintos importados</span>
                    </dt>
                    <dd>{catalogCounts.variantCount}</dd>
                  </div>
                  <div className="readiness-row">
                    <dt>
                      Variantes con USD completo
                      <span>Pares de costo y precio guardados</span>
                    </dt>
                    <dd>
                      {completeUsdItemCount} / {catalogCounts.variantCount}
                    </dd>
                  </div>
                  <div className="readiness-row">
                    <dt>
                      Variantes con publicación registrada
                      <span>Con al menos una sincronización exitosa</span>
                    </dt>
                    <dd>{publishedVariantCount}</dd>
                  </div>
                  <div className="readiness-row">
                    <dt>
                      Variantes pendientes por publicar
                      <span>Con cambios de USD o una tasa BCV distinta</span>
                    </dt>
                    <dd>
                      {pendingVariantCount === null
                        ? "—"
                        : `${pendingVariantCount} / ${completeUsdItemCount}`}
                    </dd>
                  </div>
                  <div className="readiness-row">
                    <dt>
                      Ediciones sin guardar
                      <span>Debe volver a cero antes de publicar</span>
                    </dt>
                    <dd>{dirtyItemCount}</dd>
                  </div>
                </dl>

                <div>
                  <div
                    className={`post-control ${syncDisabledReason === null ? "post-control--ready" : ""}`}
                  >
                    <div>
                      <p className="post-control__state">{postReadyItems} variantes pendientes</p>
                      <p className="post-control__reason" id="sync-precondition">
                        {postStatus}
                      </p>
                    </div>
                    <button
                      aria-describedby="sync-precondition"
                      className="button button--primary"
                      data-tutorial="sync-open"
                      type="button"
                      disabled={syncDisabledReason !== null || isSyncing}
                      onClick={() => {
                        setSyncProgress(null);
                        setIsSyncDialogOpen(true);
                      }}
                    >
                      {isSyncing ? "Sincronizando con Loyverse..." : "Sincronizar con Loyverse"}
                    </button>
                  </div>
                </div>
              </div>
            </section>
          </div>
        </div>
      </div>
      <SyncDialog
        open={isSyncDialogOpen}
        readyItems={readyItems}
        rateDate={rateDate}
        rate={previewRate ?? rateValue}
        isSyncing={isSyncing}
        progress={syncProgress}
        onOpenChange={setIsSyncDialogOpen}
        onConfirm={() => {
          void handleConfirmSync();
        }}
      />
      <CategoryMarkupModal
        open={isCategoryMarkupOpen}
        items={catalogItems}
        isApplying={applyingCategoryMarkup !== null}
        error={categoryMarkupError}
        getPreviewBlockReason={getCategoryMarkupPreviewBlockReason}
        onApply={handleApplyCategoryMarkup}
        onClearError={() => setCategoryMarkupError(null)}
        onClose={() => {
          if (applyingCategoryMarkup === null) {
            setCategoryMarkupError(null);
            setIsCategoryMarkupOpen(false);
          }
        }}
      />
      <WorkflowTutorialDialog
        open={isTutorialOpen}
        stepId={tutorialStepId}
        onStepChange={handleTutorialStepChange}
        onClose={handleCloseTutorial}
        onComplete={handleCompleteTutorial}
        onLocateTarget={handleLocateTutorialTarget}
      />
    </main>
  );
}
