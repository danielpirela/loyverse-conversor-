import { LockKeyhole, LockKeyholeOpen, Printer, Search, SlidersHorizontal } from "lucide-react";
import { useMemo, useState } from "react";

import {
  isValidMarginPercent,
  parseOptionalUsdAmount,
  tryCalculateVesAmount,
} from "../domain/pricing/money";
import type { CatalogItemView } from "../shared/contracts";
import { validateUsdAmount } from "../shared/validation";
import {
  filterCatalogItems,
  getCatalogFilterEmptyState,
  getCatalogStateCounts,
  getVisibleCatalogItems,
  hasPositiveUsdCost,
} from "./catalog-table-filter";
import type { CatalogDraft } from "./pricing-dashboard-state";

interface CatalogTableProps {
  items: CatalogItemView[];
  drafts: Record<string, CatalogDraft>;
  previewRate: string | null;
  hasSavedRate: boolean;
  savingItemId: string | null;
  savingLockItemId: string | null;
  saveErrorsByItemId: Record<string, string>;
  markupPercents: Record<string, string>;
  isItemDirty: (item: CatalogItemView) => boolean;
  onDraftChange: (itemId: string, field: keyof CatalogDraft, value: string) => void;
  onMarkupPercentChange: (itemId: string, value: string) => void;
  onApplyItemMarkup: (itemId: string, percent: number) => void;
  onToggleCategoryMarkupLock: (itemId: string) => void;
  onSave: (itemId: string) => void;
  onImport: () => void;
  onOpenCategoryMarkup: () => void;
  canExportShelfLabels: boolean;
  isShelfLabelPdfExporting: boolean;
  shelfLabelPdfStatus: string;
  shelfLabelPdfStatusTone: "default" | "warning" | "error";
  onExportShelfLabels: () => void;
  applyingCategoryMarkup: string | null;
  isImporting: boolean;
}

interface Readiness {
  label: string;
  tone: "danger" | "edited" | "hold" | "ready";
}

interface DraftErrors {
  cost: string | null;
  price: string | null;
}

function getItemLabel(item: CatalogItemView): string {
  return item.variantName ? `${item.productName} - ${item.variantName}` : item.productName;
}

function isUsdPairValid(draft: CatalogDraft): boolean {
  try {
    return hasPositiveUsdCost(draft.usdCost) && parseOptionalUsdAmount(draft.usdPrice) !== null;
  } catch {
    return false;
  }
}

function getReadiness(draft: CatalogDraft, hasSavedRate: boolean, isDirty: boolean): Readiness {
  if (isDirty) {
    return { label: "Cambios en USD sin guardar", tone: "edited" };
  }

  if (!isUsdPairValid(draft)) {
    return { label: "Se requieren valores en USD", tone: "danger" };
  }

  if (!hasSavedRate) {
    return { label: "Se requiere una tasa", tone: "hold" };
  }

  return { label: "Listo para sincronizar", tone: "ready" };
}

function ReadinessMarker({
  draft,
  hasSavedRate,
  isDirty,
}: {
  draft: CatalogDraft;
  hasSavedRate: boolean;
  isDirty: boolean;
}) {
  const readiness = getReadiness(draft, hasSavedRate, isDirty);

  return (
    <span className={`status-marker status-marker--${readiness.tone}`}>{readiness.label}</span>
  );
}

function VesValue({ value }: { value: string | null }) {
  return (
    <span className={value ? "ves-value" : "ves-value ves-value--empty"}>
      {value ? `Bs. ${value}` : "Sin calcular"}
    </span>
  );
}

export function CatalogTable({
  items,
  drafts,
  previewRate,
  hasSavedRate,
  savingItemId,
  savingLockItemId,
  saveErrorsByItemId,
  markupPercents,
  isItemDirty,
  onDraftChange,
  onMarkupPercentChange,
  onApplyItemMarkup,
  onToggleCategoryMarkupLock,
  onSave,
  onImport,
  onOpenCategoryMarkup,
  canExportShelfLabels,
  isShelfLabelPdfExporting,
  shelfLabelPdfStatus,
  shelfLabelPdfStatusTone,
  onExportShelfLabels,
  applyingCategoryMarkup,
  isImporting,
}: CatalogTableProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("");
  const [selectedState, setSelectedState] = useState("");
  const [showFilters, setShowFilters] = useState(true);
  const [showAllItems, setShowAllItems] = useState(false);

  const VISIBLE_ITEMS_DEFAULT = 20;

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const item of items) {
      set.add(item.category);
    }

    return [...set].sort(Intl.Collator().compare);
  }, [items]);

  const stateCounts = useMemo(() => {
    return getCatalogStateCounts(items, drafts, isItemDirty);
  }, [items, drafts, isItemDirty]);

  const filteredItems = useMemo(() => {
    return filterCatalogItems({
      items,
      drafts,
      searchQuery,
      selectedCategory,
      selectedState,
      isItemDirty,
    });
  }, [items, searchQuery, selectedCategory, selectedState, drafts, isItemDirty]);

  const visibleItems = useMemo(() => {
    return getVisibleCatalogItems(filteredItems, showAllItems, VISIBLE_ITEMS_DEFAULT);
  }, [filteredItems, showAllItems]);

  const draftErrors = useMemo<Record<string, DraftErrors>>(() => {
    const errors: Record<string, DraftErrors> = {};

    for (const item of items) {
      const draft = drafts[item.id];
      if (!draft) {
        continue;
      }

      errors[item.id] = {
        cost: validateUsdAmount(draft.usdCost),
        price: validateUsdAmount(draft.usdPrice),
      };
    }

    return errors;
  }, [items, drafts]);

  const hasDraftErrors = (itemId: string): boolean => {
    const errors = draftErrors[itemId];
    if (!errors) {
      return false;
    }

    return errors.cost !== null || errors.price !== null;
  };

  if (items.length === 0) {
    return (
      <section
        aria-labelledby="catalog-title"
        className="ledger-panel catalog-panel"
        data-tutorial="catalog"
      >
        <header className="ledger-panel__header">
          <div className="section-heading">
            <span aria-hidden="true" className="section-number">
              02
            </span>
            <div>
              <p className="section-kicker">Valores del catálogo</p>
              <h2 id="catalog-title">Registro de origen en USD</h2>
              <p className="section-description">
                Importe el catálogo antes de registrar valores de origen o calcular precios en VES.
              </p>
            </div>
          </div>
        </header>
        <div className="catalog-empty">
          <div className="catalog-empty__worksheet">
            <div>
              <p className="section-kicker">Hoja de trabajo vacía</p>
              <h3 className="mt-1 text-lg font-bold text-ink">
                No se importaron variantes del catálogo
              </h3>
              <p className="mt-2 max-w-[65ch] text-sm leading-6 text-muted">
                Importe los productos existentes de Loyverse cuando lo decida. La operación conserva
                los valores locales guardados y puede completar valores que antes faltaban. Revise
                cada variante antes de sincronizar.
              </p>
            </div>
            <div aria-hidden="true" className="catalog-empty__lines">
              <span />
              <span />
              <span />
            </div>
            <button
              className="button button--primary"
              data-tutorial="catalog-import"
              type="button"
              disabled={isImporting}
              onClick={onImport}
            >
              {isImporting ? "Importando catálogo..." : "Importar catálogo desde Loyverse"}
            </button>
          </div>
        </div>
      </section>
    );
  }

  const savedValueCount = items.filter(
    (item) => item.usdCost !== null && item.usdPrice !== null,
  ).length;

  return (
    <section
      aria-labelledby="catalog-title"
      className="ledger-panel catalog-panel"
      data-tutorial="catalog"
    >
      <header className="ledger-panel__header">
        <div className="section-heading">
          <span aria-hidden="true" className="section-number">
            02
          </span>
          <div>
            <p className="section-kicker">Valores del catálogo</p>
            <h2 id="catalog-title">Registro de origen en USD</h2>
            <p className="section-description">
              Edite y guarde los valores de origen en USD. Las columnas azul claro son solo vistas
              previas calculadas.
            </p>
          </div>
        </div>
        <div className="catalog-tools">
          <section aria-label="Resumen de finalización del catálogo" className="catalog-summary">
            <div>
              <strong>{items.length}</strong>
              <span>Variantes importadas</span>
            </div>
            <div>
              <strong>
                {savedValueCount}/{items.length}
              </strong>
              <span>Registros en USD completos</span>
            </div>
          </section>
          <button
            className="button button--secondary"
            data-tutorial="catalog-import"
            type="button"
            disabled={isImporting}
            onClick={onImport}
          >
            {isImporting ? "Actualizando catálogo..." : "Actualizar desde Loyverse"}
          </button>
          <button
            className="button button--secondary"
            data-tutorial="category-markup-open"
            type="button"
            disabled={items.length === 0 || applyingCategoryMarkup !== null}
            onClick={onOpenCategoryMarkup}
          >
            Margen por categoría
          </button>
          <button
            aria-busy={isShelfLabelPdfExporting || undefined}
            aria-describedby="shelf-label-pdf-status"
            className={`button button--secondary shelf-label-pdf-button${isShelfLabelPdfExporting ? " button--loading" : ""}`}
            type="button"
            disabled={!canExportShelfLabels || isShelfLabelPdfExporting}
            onClick={onExportShelfLabels}
          >
            {isShelfLabelPdfExporting ? (
              <>
                <span className="button-spinner" aria-hidden="true" />
                <span>Generando etiquetas…</span>
              </>
            ) : (
              <>
                <Printer aria-hidden="true" size={16} />
                <span>Imprimir etiqueta</span>
              </>
            )}
          </button>
          <button
            aria-expanded={showFilters}
            aria-label={showFilters ? "Esconder filtros" : "Mostrar filtros"}
            className="button button--icon"
            data-tutorial="catalog-filter-toggle"
            type="button"
            onClick={() => setShowFilters((v) => !v)}
          >
            <SlidersHorizontal size={16} />
          </button>
        </div>
        <p
          aria-live={shelfLabelPdfStatusTone === "error" ? undefined : "polite"}
          className={`catalog-label-export-status catalog-label-export-status--${shelfLabelPdfStatusTone}`}
          id="shelf-label-pdf-status"
          role={shelfLabelPdfStatusTone === "error" ? "alert" : "status"}
        >
          {shelfLabelPdfStatus}
        </p>
      </header>

      <div
        className={`catalog-filters ${showFilters ? "catalog-filters--open" : ""}`}
        data-tutorial="catalog-filters"
      >
        <div className="catalog-filters__inner">
          <div className="catalog-search" data-tutorial="catalog-search">
            <Search size={14} className="catalog-search__icon" />
            <input
              className="catalog-search__input"
              placeholder="Buscar producto..."
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setShowAllItems(false);
              }}
            />
          </div>
          <select
            aria-label="Filtrar por categoría"
            className="catalog-category-select"
            value={selectedCategory}
            onChange={(e) => {
              setSelectedCategory(e.target.value);
              setShowAllItems(false);
            }}
          >
            <option value="">Todas las categorías</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
          <select
            aria-label="Filtrar por estado"
            className="catalog-state-select"
            data-tutorial="catalog-state-filter"
            value={selectedState}
            onChange={(e) => {
              setSelectedState(e.target.value);
              setShowAllItems(false);
            }}
          >
            <option value="">Todos los estados ({items.length})</option>
            <option value="missing-price">Sin precio ({stateCounts.missing})</option>
            <option value="without-cost">Sin costo ({stateCounts.withoutCost})</option>
            <option value="unsaved">Sin guardar ({stateCounts.unsaved})</option>
            <option value="saved">Guardado ({stateCounts.saved})</option>
          </select>
          {filteredItems.length < items.length ? (
            <p aria-live="polite" className="catalog-filter-count">
              {filteredItems.length} de {items.length} variantes
            </p>
          ) : null}
        </div>
      </div>

      <table className="catalog-ledger">
        <caption>
          Valores del catálogo en USD y su vista previa actual de precios calculados en VES
        </caption>
        <colgroup>
          <col className="column-product" />
          <col className="column-usd" />
          <col className="column-usd" />
          <col className="column-markup" />
          <col className="column-markup-action" />
          <col className="column-ves" />
          <col className="column-ves" />
          <col className="column-status" />
          <col className="column-action" />
        </colgroup>
        <thead>
          <tr>
            <th scope="col">Producto y variante</th>
            <th scope="col">Costo (USD)</th>
            <th scope="col">Precio (USD)</th>
            <th scope="col">Margen %</th>
            <th scope="col"></th>
            <th className="calculated-column" scope="col">
              Costo (VES)
            </th>
            <th className="calculated-column" scope="col">
              Precio (VES)
            </th>
            <th scope="col">Estado de preparación</th>
            <th scope="col">Acción</th>
          </tr>
        </thead>
        <tbody>
          {filteredItems.length === 0 ? (
            <tr>
              <td className="catalog-empty-row" colSpan={9}>
                {getCatalogFilterEmptyState(searchQuery, selectedCategory, selectedState)}
              </td>
            </tr>
          ) : (
            visibleItems.map((item, visibleIndex) => {
              const draft = drafts[item.id] ?? {
                usdCost: item.usdCost ?? "",
                usdPrice: item.usdPrice ?? "",
              };
              const vesCost = tryCalculateVesAmount(draft.usdCost, previewRate)?.value ?? null;
              const vesPrice = tryCalculateVesAmount(draft.usdPrice, previewRate)?.value ?? null;
              const itemLabel = getItemLabel(item);
              const itemErrors = draftErrors[item.id];
              const costError = itemErrors?.cost ?? null;
              const priceError = itemErrors?.price ?? null;
              const saveError = saveErrorsByItemId[item.id];
              const saveErrorId = `save-error-${item.id}`;
              const costErrorId = `cost-error-${item.id}`;
              const priceErrorId = `price-error-${item.id}`;
              const describedBy =
                [saveError ? saveErrorId : null, costError ? costErrorId : null]
                  .filter(Boolean)
                  .join(" ") || undefined;
              const priceDescribedBy =
                [saveError ? saveErrorId : null, priceError ? priceErrorId : null]
                  .filter(Boolean)
                  .join(" ") || undefined;
              const canSave =
                savingItemId !== item.id &&
                applyingCategoryMarkup !== item.category &&
                !hasDraftErrors(item.id) &&
                isItemDirty(item);
              const isCategoryMarkupApplying = applyingCategoryMarkup === item.category;

              const markupValue = markupPercents[item.id] ?? "";
              const canApplyMarkup =
                item.usdCost !== null &&
                markupValue.trim().length > 0 &&
                savingItemId !== item.id &&
                applyingCategoryMarkup !== item.category;

              const handleApplyItemMarkup = (): void => {
                const percent = Number.parseFloat(markupValue);
                if (isValidMarginPercent(percent)) {
                  onApplyItemMarkup(item.id, percent);
                }
              };

              return (
                <tr
                  key={item.id}
                  data-tutorial={visibleIndex === 0 ? "catalog-first-visible-row" : undefined}
                >
                  <td className="catalog-name-cell">
                    <span aria-hidden="true" className="mobile-cell-label">
                      Producto y variante
                    </span>
                    <p className="catalog-name">{item.productName}</p>
                    {item.variantName ? (
                      <p className="catalog-variant">{item.variantName}</p>
                    ) : null}
                    <p className="catalog-category-tag">{item.category}</p>
                    <button
                      aria-label={
                        savingLockItemId === item.id
                          ? `Guardando protección por categoría para ${itemLabel}`
                          : item.categoryMarkupLocked
                            ? `Permitir margen por categoría para ${itemLabel}`
                            : `Proteger ${itemLabel} del margen por categoría`
                      }
                      aria-busy={savingLockItemId === item.id || undefined}
                      aria-pressed={item.categoryMarkupLocked}
                      className={`category-lock-toggle ${
                        item.categoryMarkupLocked
                          ? "category-lock-toggle--locked"
                          : "category-lock-toggle--unlocked"
                      }`}
                      data-tutorial={visibleIndex === 0 ? "category-lock" : undefined}
                      type="button"
                      disabled={savingLockItemId === item.id || applyingCategoryMarkup !== null}
                      title={
                        item.categoryMarkupLocked
                          ? "Protegido del margen por categoría; la edición manual sigue disponible"
                          : "Disponible para margen por categoría"
                      }
                      onClick={() => onToggleCategoryMarkupLock(item.id)}
                    >
                      {item.categoryMarkupLocked ? (
                        <LockKeyhole aria-hidden="true" size={14} />
                      ) : (
                        <LockKeyholeOpen aria-hidden="true" size={14} />
                      )}
                    </button>
                  </td>
                  <td className={costError ? "field--invalid" : undefined}>
                    <span aria-hidden="true" className="mobile-cell-label">
                      Costo (USD)
                    </span>
                    <label className="sr-only" htmlFor={`cost-${item.id}`}>
                      Costo en USD para {itemLabel}
                    </label>
                    <span className="catalog-usd-input-wrap">
                      <input
                        aria-describedby={describedBy}
                        aria-invalid={costError ? true : undefined}
                        id={`cost-${item.id}`}
                        className="ledger-input"
                        inputMode="decimal"
                        placeholder="Costo"
                        value={draft.usdCost}
                        disabled={isCategoryMarkupApplying}
                        onChange={(event) => onDraftChange(item.id, "usdCost", event.target.value)}
                      />
                      {draft.usdCost.trim().length > 0 ? (
                        <span aria-hidden="true" className="catalog-usd-input-wrap__suffix">
                          $
                        </span>
                      ) : null}
                    </span>
                    {costError ? (
                      <p className="field-error" id={costErrorId} role="alert">
                        {costError}
                      </p>
                    ) : null}
                  </td>
                  <td className={priceError ? "field--invalid" : undefined}>
                    <span aria-hidden="true" className="mobile-cell-label">
                      Precio (USD)
                    </span>
                    <label className="sr-only" htmlFor={`price-${item.id}`}>
                      Precio en USD para {itemLabel}
                    </label>
                    <span className="catalog-usd-input-wrap">
                      <input
                        aria-describedby={priceDescribedBy}
                        aria-invalid={priceError ? true : undefined}
                        id={`price-${item.id}`}
                        className="ledger-input"
                        inputMode="decimal"
                        placeholder="Precio"
                        value={draft.usdPrice}
                        disabled={isCategoryMarkupApplying}
                        onChange={(event) => onDraftChange(item.id, "usdPrice", event.target.value)}
                      />
                      {draft.usdPrice.trim().length > 0 ? (
                        <span aria-hidden="true" className="catalog-usd-input-wrap__suffix">
                          $
                        </span>
                      ) : null}
                    </span>
                    {priceError ? (
                      <p className="field-error" id={priceErrorId} role="alert">
                        {priceError}
                      </p>
                    ) : null}
                  </td>
                  <td className="catalog-markup-cell">
                    <span aria-hidden="true" className="mobile-cell-label">
                      Margen %
                    </span>
                    <label className="sr-only" htmlFor={`markup-${item.id}`}>
                      Porcentaje de margen para {itemLabel}
                    </label>
                    <span className="catalog-markup-input-wrap">
                      <input
                        id={`markup-${item.id}`}
                        className="ledger-input ledger-input--markup"
                        data-tutorial={visibleIndex === 0 ? "individual-markup" : undefined}
                        type="number"
                        min="0"
                        max="99.99"
                        step="0.01"
                        inputMode="decimal"
                        placeholder="0"
                        value={markupValue}
                        disabled={isCategoryMarkupApplying}
                        onChange={(event) => onMarkupPercentChange(item.id, event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter") {
                            event.preventDefault();
                            handleApplyItemMarkup();
                          }
                        }}
                      />
                      {markupValue.trim().length > 0 ? (
                        <span aria-hidden="true" className="catalog-markup-input-wrap__suffix">
                          %
                        </span>
                      ) : null}
                    </span>
                  </td>
                  <td className="catalog-markup-action-cell">
                    <button
                      className="button button--quiet"
                      type="button"
                      disabled={!canApplyMarkup}
                      onClick={handleApplyItemMarkup}
                    >
                      Aplicar
                    </button>
                  </td>
                  <td className="calculated-column">
                    <span aria-hidden="true" className="mobile-cell-label">
                      Costo (VES)
                    </span>
                    <VesValue value={vesCost} />
                  </td>
                  <td className="calculated-column">
                    <span aria-hidden="true" className="mobile-cell-label">
                      Precio (VES)
                    </span>
                    <VesValue value={vesPrice} />
                  </td>
                  <td className="catalog-state-cell">
                    <span aria-hidden="true" className="mobile-cell-label">
                      Estado de preparación
                    </span>
                    <ReadinessMarker
                      draft={draft}
                      hasSavedRate={hasSavedRate}
                      isDirty={isItemDirty(item)}
                    />
                  </td>
                  <td className="catalog-action-cell">
                    <button
                      aria-describedby={saveError ? saveErrorId : undefined}
                      className="button button--quiet"
                      data-tutorial={visibleIndex === 0 ? "save-usd" : undefined}
                      type="button"
                      disabled={!canSave}
                      onClick={() => onSave(item.id)}
                    >
                      {savingItemId === item.id ? "Guardando..." : "Guardar USD"}
                    </button>
                    {saveError ? (
                      <p className="catalog-save-error" id={saveErrorId} role="alert">
                        No se pudo guardar {itemLabel}. {saveError}
                      </p>
                    ) : null}
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
      {filteredItems.length > VISIBLE_ITEMS_DEFAULT ? (
        <div className="catalog-show-more">
          <button
            className="button button--secondary"
            type="button"
            onClick={() => setShowAllItems((v) => !v)}
          >
            {showAllItems ? "Ver menos" : `Ver todos (${filteredItems.length} productos)`}
          </button>
        </div>
      ) : null}
    </section>
  );
}
