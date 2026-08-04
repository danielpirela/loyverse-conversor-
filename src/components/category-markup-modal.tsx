import { useEffect, useMemo, useReducer, useRef, useState } from "react";
import { getCategoryMarkupPreviewPdfAvailability } from "../domain/pricing/category-markup-preview-pdf";
import type { CatalogItemView } from "../shared/contracts";
import {
  type CategoryMarkupPriceDirection,
  categoryMarkupModalReducer,
  createCategoryMarkupPreview,
  getCategoryMarkupEmptyStateMessage,
  getCategoryMarkupSubmissionDecision,
  initialCategoryMarkupModalState,
} from "./category-markup-preview";
import {
  beginCategoryMarkupPreviewPdfOperation,
  completeCategoryMarkupPreviewPdfOperation,
  createCategoryMarkupPreviewPdfOperationState,
  resetCategoryMarkupPreviewPdfOperation,
  shouldRestoreCategoryMarkupPreviewPdfFocus,
} from "./category-markup-preview-pdf-operation";

interface CategoryMarkupModalProps {
  open: boolean;
  items: CatalogItemView[];
  isApplying: boolean;
  error: string | null;
  getPreviewBlockReason: (category: string) => string | null;
  onApply: (category: string, percent: number) => Promise<void>;
  onClearError: () => void;
  onClose: () => void;
}

const directionLabels: Record<CategoryMarkupPriceDirection, string> = {
  higher: "Sube",
  lower: "Baja",
  unchanged: "Sin cambio",
  new: "Precio nuevo",
};

type PdfExportFeedback =
  | { tone: "success"; message: string }
  | { tone: "error"; message: string }
  | null;

export function CategoryMarkupModal({
  open,
  items,
  isApplying,
  error,
  getPreviewBlockReason,
  onApply,
  onClearError,
  onClose,
}: CategoryMarkupModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const categorySelectRef = useRef<HTMLSelectElement>(null);
  const previewHeadingRef = useRef<HTMLHeadingElement>(null);
  const pdfExportButtonRef = useRef<HTMLButtonElement>(null);
  const pdfOperationRef = useRef(createCategoryMarkupPreviewPdfOperationState());
  const restorePdfFocusRef = useRef(false);
  const previewRevisionRef = useRef(0);
  const [exiting, setExiting] = useState(false);
  const [isPdfExporting, setIsPdfExporting] = useState(false);
  const [pdfExportFeedback, setPdfExportFeedback] = useState<PdfExportFeedback>(null);
  const [state, dispatch] = useReducer(categoryMarkupModalReducer, initialCategoryMarkupModalState);
  const { percent, selectedCategory, step } = state;
  const isBusy = isApplying || isPdfExporting;

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const item of items) {
      set.add(item.category);
    }
    return [...set].sort(Intl.Collator().compare);
  }, [items]);

  const preview = useMemo(
    () => createCategoryMarkupPreview(items, selectedCategory, Number(percent)),
    [items, percent, selectedCategory],
  );
  const emptyStateMessage = getCategoryMarkupEmptyStateMessage(preview);
  const pendingEditMessage =
    selectedCategory.length > 0 ? getPreviewBlockReason(selectedCategory) : null;
  const pdfExportAvailability = getCategoryMarkupPreviewPdfAvailability({
    preview,
    validationMessage: pendingEditMessage ?? preview.validationMessage,
    isApplying,
    isExporting: isPdfExporting,
  });

  useEffect(() => {
    if (open) {
      setExiting(false);
      if (!dialogRef.current?.open) {
        dialogRef.current?.showModal();
      }
    } else if (dialogRef.current?.open) {
      setExiting(true);
      const timer = setTimeout(() => {
        dialogRef.current?.close();
        setExiting(false);
      }, 200);
      return () => clearTimeout(timer);
    }
  }, [open]);

  useEffect(() => {
    if (!open) {
      pdfOperationRef.current = resetCategoryMarkupPreviewPdfOperation(pdfOperationRef.current);
      restorePdfFocusRef.current = false;
      setIsPdfExporting(false);
      setPdfExportFeedback(null);
      dispatch({ type: "reset" });
    }
  }, [open]);

  useEffect(() => {
    previewRevisionRef.current += 1;
    setPdfExportFeedback(null);
  }, [items, percent, selectedCategory]);

  useEffect(() => {
    if (!open || isBusy) {
      return;
    }

    if (step === "preview") {
      previewHeadingRef.current?.focus();
    } else {
      categorySelectRef.current?.focus();
    }
  }, [open, step]);

  useEffect(() => {
    const shouldRestoreFocus = shouldRestoreCategoryMarkupPreviewPdfFocus(pdfOperationRef.current, {
      open,
      isPreviewStep: step === "preview",
      isExportAvailable: pdfExportAvailability.isAvailable,
      restorationRequested: restorePdfFocusRef.current,
    });
    if (!open || step !== "preview") {
      restorePdfFocusRef.current = false;
      return;
    }
    const operationSettled =
      pdfOperationRef.current.activeOperationId === null &&
      (pdfOperationRef.current.phase === "success" || pdfOperationRef.current.phase === "error");
    if (operationSettled) {
      const exportButton = pdfExportButtonRef.current;
      restorePdfFocusRef.current = false;
      if (
        shouldRestoreFocus &&
        dialogRef.current?.open &&
        exportButton !== null &&
        !exportButton.disabled
      ) {
        exportButton.focus();
      }
    }
  }, [isPdfExporting, open, step, pdfExportAvailability.isAvailable]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const decision = getCategoryMarkupSubmissionDecision(state, {
      isApplying: isBusy,
      pendingEditMessage,
      preview,
    });

    if (decision.kind === "preview") {
      onClearError();
      dispatch({ type: "show-preview" });
      return;
    }

    if (decision.kind === "apply") {
      await onApply(decision.category, decision.percent);
    }
  }

  function handleKeyDown(event: React.KeyboardEvent): void {
    if (event.key === "Escape" && !isBusy) {
      onClose();
    }
  }

  async function handleExportPdf(): Promise<void> {
    const start = beginCategoryMarkupPreviewPdfOperation(pdfOperationRef.current, {
      preview,
      validationMessage: pendingEditMessage ?? preview.validationMessage,
      category: selectedCategory,
      marginPercent: Number(percent),
      generatedAt: new Date(),
      isApplying,
    });
    if (!start.started) {
      if (pdfOperationRef.current.activeOperationId === null) {
        setPdfExportFeedback({ tone: "error", message: start.reason });
      }
      return;
    }

    pdfOperationRef.current = start.state;
    const previewRevision = previewRevisionRef.current;
    restorePdfFocusRef.current = true;
    setPdfExportFeedback(null);
    setIsPdfExporting(true);
    let operationCompleted = false;

    try {
      const { downloadCategoryMarkupPreviewPdf } = await import(
        "./category-markup-preview-pdf-export"
      );

      await downloadCategoryMarkupPreviewPdf(start.snapshot);
      const completion = completeCategoryMarkupPreviewPdfOperation(
        pdfOperationRef.current,
        start.operationId,
        "success",
      );
      pdfOperationRef.current = completion.state;
      operationCompleted = completion.accepted;
      if (completion.accepted && previewRevisionRef.current === previewRevision) {
        setPdfExportFeedback({
          tone: "success",
          message: `PDF descargado con ${start.snapshot.rows.length} precio(s) de la vista previa.`,
        });
      }
    } catch {
      const completion = completeCategoryMarkupPreviewPdfOperation(
        pdfOperationRef.current,
        start.operationId,
        "error",
      );
      pdfOperationRef.current = completion.state;
      operationCompleted = completion.accepted;
      if (completion.accepted && previewRevisionRef.current === previewRevision) {
        setPdfExportFeedback({
          tone: "error",
          message:
            "No se pudo generar el PDF. Verifique que el navegador permita descargas e inténtelo de nuevo.",
        });
      }
    } finally {
      if (operationCompleted) {
        setIsPdfExporting(false);
      }
    }
  }

  const submissionDecision = getCategoryMarkupSubmissionDecision(state, {
    isApplying: isBusy,
    pendingEditMessage,
    preview,
  });
  const canSubmit = submissionDecision.kind === "preview" || submissionDecision.kind === "apply";
  const blockingMessage =
    pendingEditMessage ?? (step === "preview" ? preview.validationMessage : null);
  const description =
    step === "edit"
      ? "Seleccione la categoría y el margen. Antes de guardar podrá revisar cada precio calculado."
      : "Revise los precios calculados. Nada se guardará hasta que confirme este último paso.";

  return (
    <dialog
      ref={dialogRef}
      aria-describedby="category-markup-description"
      aria-labelledby="category-markup-title"
      aria-busy={isBusy}
      className={`category-markup-dialog ${
        step === "preview" ? "category-markup-dialog--preview" : ""
      } ${exiting ? "category-markup-dialog--exit" : ""}`}
      onClose={onClose}
      onCancel={(event) => {
        event.preventDefault();
        if (!isBusy) onClose();
      }}
      onKeyDown={handleKeyDown}
    >
      <div className="category-markup-dialog__surface">
        <header className="category-markup-dialog__header">
          <p className="category-markup-dialog__step" aria-live="polite">
            Paso {step === "edit" ? "1" : "2"} de 2 · {step === "edit" ? "Configurar" : "Revisar"}
          </p>
          <h2 className="category-markup-dialog__title" id="category-markup-title">
            Margen por categoría
          </h2>
          <p className="category-markup-dialog__description" id="category-markup-description">
            {description}
          </p>
        </header>

        <form className="category-markup-dialog__form" onSubmit={handleSubmit}>
          <div className="category-markup-dialog__body">
            {step === "edit" ? (
              <div className="category-markup-dialog__fields">
                <div className="category-markup-field">
                  <label className="category-markup-field__label" htmlFor="cm-category">
                    Categoría
                  </label>
                  <select
                    ref={categorySelectRef}
                    id="cm-category"
                    className="category-markup-field__select"
                    value={selectedCategory}
                    disabled={isBusy}
                    onChange={(event) => {
                      onClearError();
                      dispatch({ type: "select-category", category: event.target.value });
                    }}
                  >
                    <option value="">Seleccione una categoría</option>
                    {categories.map((category) => (
                      <option key={category} value={category}>
                        {category}
                      </option>
                    ))}
                  </select>
                  {selectedCategory.length > 0 ? (
                    <p className="category-markup-field__hint" aria-live="polite">
                      {preview.eligibleCount} afectada(s); {preview.skippedLockedCount}{" "}
                      protegida(s); {preview.skippedWithoutCostCount} sin costo USD válido
                    </p>
                  ) : null}
                </div>

                <div className="category-markup-field">
                  <label className="category-markup-field__label" htmlFor="cm-percent">
                    Margen de ganancia (%)
                  </label>
                  <input
                    id="cm-percent"
                    className="category-markup-field__input"
                    type="number"
                    min="0"
                    max="99.99"
                    step="0.01"
                    inputMode="decimal"
                    placeholder="Ej.: 30"
                    value={percent}
                    disabled={isBusy}
                    onChange={(event) => {
                      onClearError();
                      dispatch({ type: "change-percent", percent: event.target.value });
                    }}
                  />
                  <p className="category-markup-field__hint">
                    Se usa margen bruto: costo ÷ (1 − margen).
                  </p>
                </div>
              </div>
            ) : (
              <section
                className="category-markup-preview"
                aria-labelledby="markup-preview-title"
                data-tutorial="category-markup-preview"
              >
                <h3 ref={previewHeadingRef} id="markup-preview-title" tabIndex={-1}>
                  Precios que se guardarán
                </h3>

                <dl className="category-markup-preview__context">
                  <div>
                    <dt>Categoría</dt>
                    <dd>{selectedCategory}</dd>
                  </div>
                  <div>
                    <dt>Margen elegido</dt>
                    <dd>{percent}%</dd>
                  </div>
                </dl>

                <dl className="category-markup-preview__summary" aria-label="Resumen del cambio">
                  <div>
                    <dt>Afectadas</dt>
                    <dd>{preview.eligibleCount}</dd>
                  </div>
                  <div>
                    <dt>Protegidas</dt>
                    <dd>{preview.skippedLockedCount}</dd>
                  </div>
                  <div>
                    <dt>Sin costo USD válido</dt>
                    <dd>{preview.skippedWithoutCostCount}</dd>
                  </div>
                </dl>

                {preview.rows.length > 0 ? (
                  <section
                    className="category-markup-preview__register"
                    aria-label={`Vista previa de ${preview.rows.length} precios`}
                  >
                    <table className="category-markup-preview__table">
                      <thead>
                        <tr>
                          <th scope="col">Producto y variante</th>
                          <th scope="col">Precio actual</th>
                          <th scope="col">Precio nuevo</th>
                          <th scope="col">Cambio</th>
                        </tr>
                      </thead>
                      <tbody>
                        {preview.rows.map((row) => (
                          <tr key={row.id}>
                            <th scope="row">
                              <span className="category-markup-preview__product">
                                {row.productName}
                              </span>
                              {row.variantName ? (
                                <span className="category-markup-preview__variant">
                                  {row.variantName}
                                </span>
                              ) : null}
                            </th>
                            <td>
                              <span
                                className="category-markup-preview__cell-label"
                                aria-hidden="true"
                              >
                                Precio actual
                              </span>
                              <span className="category-markup-preview__money">
                                {row.currentPrice === null
                                  ? "Sin precio válido"
                                  : `$ ${row.currentPrice}`}
                              </span>
                            </td>
                            <td className="category-markup-preview__new-price">
                              <span
                                className="category-markup-preview__cell-label"
                                aria-hidden="true"
                              >
                                Precio nuevo
                              </span>
                              <strong className="category-markup-preview__money">
                                $ {row.newPrice}
                              </strong>
                            </td>
                            <td>
                              <span
                                className="category-markup-preview__cell-label"
                                aria-hidden="true"
                              >
                                Cambio
                              </span>
                              <span
                                className={`category-markup-preview__direction category-markup-preview__direction--${row.direction}`}
                              >
                                {directionLabels[row.direction]}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </section>
                ) : preview.validationMessage === null ? (
                  <p className="category-markup-preview__empty" role="status">
                    {emptyStateMessage}
                  </p>
                ) : null}
              </section>
            )}

            {(blockingMessage ?? error) ? (
              <p className="category-markup-dialog__error" role="alert">
                {blockingMessage ?? error}
              </p>
            ) : null}
            {isApplying ? (
              <p className="category-markup-dialog__progress" role="status" aria-live="polite">
                Guardando {preview.eligibleCount} precio(s) en “{selectedCategory}”. Mantenga este
                diálogo abierto hasta finalizar.
              </p>
            ) : null}
          </div>

          {step === "preview" ? (
            <section
              className="category-markup-dialog__pdf-export"
              aria-labelledby="category-markup-pdf-title"
            >
              <div className="category-markup-dialog__pdf-copy">
                <h4 id="category-markup-pdf-title">Documento de revisión</h4>
                <p id="category-markup-pdf-description">
                  Descargue exactamente esta vista previa. El PDF no aplica ni guarda cambios.
                </p>
                {isPdfExporting ? (
                  <p
                    className="category-markup-dialog__pdf-status"
                    id="category-markup-pdf-status"
                    role="status"
                    aria-live="polite"
                  >
                    Generando el PDF. Mantenga este diálogo abierto hasta finalizar.
                  </p>
                ) : pdfExportFeedback ? (
                  <p
                    className={`category-markup-dialog__pdf-status category-markup-dialog__pdf-status--${pdfExportFeedback.tone}`}
                    id="category-markup-pdf-status"
                    role={pdfExportFeedback.tone === "error" ? "alert" : "status"}
                    aria-live="polite"
                  >
                    {pdfExportFeedback.message}
                  </p>
                ) : null}
              </div>
              <button
                ref={pdfExportButtonRef}
                className="button button--secondary category-markup-dialog__pdf-button"
                data-tutorial="category-markup-pdf"
                type="button"
                aria-describedby="category-markup-pdf-description"
                disabled={!pdfExportAvailability.isAvailable}
                onClick={() => {
                  void handleExportPdf();
                }}
              >
                {isPdfExporting ? "Generando PDF..." : "Exportar PDF"}
              </button>
            </section>
          ) : null}

          <footer className="category-markup-dialog__footer">
            {step === "preview" ? (
              <button
                className="button button--secondary"
                type="button"
                disabled={isBusy}
                onClick={() => {
                  onClearError();
                  setPdfExportFeedback(null);
                  dispatch({ type: "back" });
                }}
              >
                Volver
              </button>
            ) : null}
            <button
              className="button button--secondary"
              type="button"
              disabled={isBusy}
              onClick={onClose}
            >
              Cancelar
            </button>
            <button className="button button--primary" type="submit" disabled={!canSubmit}>
              {step === "edit"
                ? "Revisar precios"
                : isApplying
                  ? `Guardando ${preview.eligibleCount} precio(s)...`
                  : `Confirmar y guardar ${preview.eligibleCount} precio(s)`}
            </button>
          </footer>
        </form>
      </div>
    </dialog>
  );
}
