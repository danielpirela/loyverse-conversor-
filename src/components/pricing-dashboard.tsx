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
  type CatalogDraft,
  clearCategoryMarkupSaveErrors,
  getCatalogCounts,
  getCategoryMarkupNoUpdateMessage,
  getSyncStatusMarker,
  mergeCategoryMarkupCatalogItems,
  mergeCategoryMarkupDrafts,
  mergeCategoryMarkupPercents,
} from "./pricing-dashboard-state";
import { RatePanel } from "./rate-panel";
import { SyncDialog } from "./sync-dialog";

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

function isDraftDirty(item: CatalogItemView, draft: CatalogDraft | undefined): boolean {
  if (!draft) {
    return false;
  }

  return (
    String(draft.usdCost) !== String(item.usdCost ?? "") ||
    String(draft.usdPrice) !== String(item.usdPrice ?? "")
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

function getCatalogItemMarkupValue(item: CatalogItemView): string {
  if (item.markupPercent !== null) {
    return String(item.markupPercent);
  }

  if (item.usdCost === null || item.usdPrice === null) {
    return "";
  }

  const margin = calculateMarginPercent(item.usdCost, item.usdPrice);
  return margin === null ? "" : String(margin);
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
  const [savingItemId, setSavingItemId] = useState<string | null>(null);
  const [savingLockItemId, setSavingLockItemId] = useState<string | null>(null);
  const [itemSaveErrors, setItemSaveErrors] = useState<Record<string, string>>({});
  const [isImporting, setIsImporting] = useState(false);
  const [isSyncDialogOpen, setIsSyncDialogOpen] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncProgress, setSyncProgress] = useState<SyncProgress | null>(null);
  const [markupPercents, setMarkupPercents] = useState<Record<string, string>>({});
  const [isCategoryMarkupOpen, setIsCategoryMarkupOpen] = useState(false);
  const [applyingCategoryMarkup, setApplyingCategoryMarkup] = useState<string | null>(null);
  const [categoryMarkupError, setCategoryMarkupError] = useState<string | null>(null);

  function applyDashboardData(data: DashboardData): void {
    setDashboard({ kind: "ready", data });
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
  const inFlightItemSaves = useRef<Set<string>>(new Set());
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

      if (isComplete && isDirty && savingItemId !== itemId && !categoryBatchIsActive) {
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

            inFlightItemSaves.current.add(itemId);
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
              inFlightItemSaves.current.delete(itemId);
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
  }, [drafts, dashboard, savingItemId, markupPercents, applyingCategoryMarkup]);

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
  }

  function handleDraftChange(itemId: string, field: keyof CatalogDraft, value: string): void {
    clearItemSaveError(itemId);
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

    clearItemSaveError(itemId);
    const timer = autoSaveTimers.current[itemId];
    if (timer) {
      clearTimeout(timer);
      delete autoSaveTimers.current[itemId];
    }
    const submittedCost = String(draft.usdCost).trim();
    const submittedPrice = String(draft.usdPrice).trim();
    const submittedMarkup = markupPercents[itemId] ?? "";
    inFlightItemSaves.current.add(itemId);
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
      inFlightItemSaves.current.delete(itemId);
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

    const pendingManualEdits = eligibleItems.filter(
      (item) =>
        isDraftDirty(item, drafts[item.id]) ||
        (markupPercents[item.id] ?? "") !== getCatalogItemMarkupValue(item),
    );
    if (pendingManualEdits.length > 0) {
      const message = `Hay ${pendingManualEdits.length} producto(s) con ediciones manuales pendientes. Guárdelas o aplique el margen individual y vuelva a intentarlo.`;
      setCategoryMarkupError(message);
      sileo.error({ title: "Ediciones pendientes", description: message });
      return;
    }

    const savesInProgress = eligibleItems.filter((item) =>
      inFlightItemSaves.current.has(item.id),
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
      setSavingLockItemId(null);
    }
  }

  async function handleAbortStaleSync(): Promise<void> {
    if (!staleSyncRunId) return;
    sileo.info({ title: "Aviso", description: "Abortando sincronización anterior..." });

    const result = await abortSyncRun({ data: { runId: staleSyncRunId } });
    if (result.ok) {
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
      description: "Leyendo el catálogo de Loyverse. Los valores en USD permanecerán vacíos.",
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
      setSyncProgress(currentProgress);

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
        setSyncProgress(currentProgress);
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
      <main className="error-shell">
        <section className="error-docket" role="alert">
          <div className="error-docket__bar">Espacio de trabajo no disponible</div>
          <div className="error-docket__body">
            <h1>No se pudo cargar el registro local de precios</h1>
            <p>{dashboard.message}</p>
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
          </div>
        </section>
      </main>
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
      : !pdfExportAvailability.isAvailable
        ? pdfExportAvailability.reason
        : hasDirtyItems || !rateIsSaved
          ? "El PDF incluirá la vista previa actual, con cambios locales aún no guardados."
          : "El PDF incluirá el catálogo completo, sin filtros ni límites de la tabla.";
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
        <header className="control-header">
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
        </header>

        {staleSyncRunId ? (
          <div className="stale-sync-banner" role="alert">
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
                canExportPdf={pdfExportAvailability.isAvailable}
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
              applyingCategoryMarkup={applyingCategoryMarkup}
              isImporting={isImporting}
            />

            <section aria-labelledby="review-title" className="ledger-panel review-panel">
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
        onApply={handleApplyCategoryMarkup}
        onClose={() => {
          if (applyingCategoryMarkup === null) {
            setCategoryMarkupError(null);
            setIsCategoryMarkupOpen(false);
          }
        }}
      />
    </main>
  );
}
