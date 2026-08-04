import { FileDown } from "lucide-react";
import { useMemo } from "react";
import type { ExchangeRateView } from "../shared/contracts";
import { validateExchangeRate } from "../shared/validation";

interface RatePanelProps {
  rateDate: string;
  rateValue: string;
  source: string;
  notes: string;
  previewRate: string | null;
  savedRate: ExchangeRateView | null;
  isCurrentRateSaved: boolean;
  isSaving: boolean;
  isPdfExporting: boolean;
  canExportPdf: boolean;
  pdfExportStatus: string;
  hasPdfExportError: boolean;
  onRateDateChange: (value: string) => void;
  onRateValueChange: (value: string) => void;
  onSourceChange: (value: string) => void;
  onNotesChange: (value: string) => void;
  onSave: () => void;
  onExportPdf: () => void;
}

export function RatePanel({
  rateDate,
  rateValue,
  source,
  notes,
  previewRate,
  savedRate,
  isCurrentRateSaved,
  isSaving,
  isPdfExporting,
  canExportPdf,
  pdfExportStatus,
  hasPdfExportError,
  onRateDateChange,
  onRateValueChange,
  onSourceChange,
  onNotesChange,
  onSave,
  onExportPdf,
}: RatePanelProps) {
  const rateError = useMemo(() => validateExchangeRate(rateValue), [rateValue]);
  const rateErrorId = "rate-error";

  const previewDescription = previewRate
    ? `Vista previa actual: 1 USD = ${previewRate} VES.`
    : "Ingrese una tasa y guárdela para generar la vista previa en VES.";
  const rateStatus = isCurrentRateSaved
    ? { label: "Tasa actual guardada", tone: "ready" }
    : savedRate
      ? { label: "Cambios sin guardar", tone: "edited" }
      : { label: "Se requiere una tasa", tone: "hold" };

  const canSave = rateValue.trim().length > 0 && rateError === null && !isSaving;

  return (
    <section
      aria-labelledby="rate-panel-title"
      className="ledger-panel rate-panel"
      data-tutorial="daily-rate"
    >
      <header className="ledger-panel__header">
        <div className="section-heading">
          <span aria-hidden="true" className="section-number">
            01
          </span>
          <div>
            <p className="section-kicker">Tasa diaria</p>
            <h2 id="rate-panel-title">Registro de tipo de cambio BCV</h2>
            <p className="section-description">
              Guarde la tasa utilizada para esta fecha y luego calcule la hoja de trabajo local en
              VES.
            </p>
          </div>
        </div>
        <div className="rate-panel__header-actions">
          <button
            aria-busy={isPdfExporting || undefined}
            aria-describedby="pdf-export-status"
            aria-label="Exportar el catálogo completo en PDF"
            className={`button button--export-pdf${isPdfExporting ? " button--loading" : ""}`}
            data-tutorial="catalog-pdf"
            disabled={!canExportPdf || isPdfExporting}
            type="button"
            onClick={onExportPdf}
          >
            {isPdfExporting ? (
              <>
                <span className="button-spinner" aria-hidden="true" />
                <span>Generando PDF...</span>
              </>
            ) : (
              <>
                <FileDown aria-hidden="true" size={17} />
                <span>Exportar PDF</span>
              </>
            )}
          </button>
          <p
            aria-live={hasPdfExportError ? undefined : "polite"}
            className={`rate-panel__export-status${hasPdfExportError ? " rate-panel__export-status--error" : ""}`}
            id="pdf-export-status"
            role={hasPdfExportError ? "alert" : undefined}
          >
            {pdfExportStatus}
          </p>
        </div>
      </header>

      <div className="rate-panel__body">
        <div className="rate-docket">
          <span className="rate-docket__label">Vista previa calculada</span>
          <span className="rate-docket__source">{rateDate || "Sin fecha"}</span>
          <p className="rate-docket__value">
            {previewRate ? `1 USD = ${previewRate} VES` : "Sin calcular"}
          </p>
          <span className={`status-marker status-marker--${rateStatus.tone}`}>
            {rateStatus.label}
          </span>
          <span className="rate-docket__source">Fuente: {source || "No ingresada"}</span>
        </div>

        <div className="field-grid">
          <label className="field">
            <span className="field-label">Fecha de la tasa</span>
            <input
              type="date"
              value={rateDate}
              onChange={(event) => onRateDateChange(event.target.value)}
            />
          </label>
          <label className={`field${rateError ? " field--invalid" : ""}`}>
            <span className="field-label">Tasa BCV (VES por USD)</span>
            <input
              aria-describedby={rateError ? rateErrorId : "rounding-policy"}
              aria-invalid={rateError ? true : undefined}
              inputMode="decimal"
              placeholder="36.250000"
              value={rateValue}
              onChange={(event) => onRateValueChange(event.target.value)}
            />
            {rateError ? (
              <p className="field-error" id={rateErrorId} role="alert">
                {rateError}
              </p>
            ) : null}
          </label>
          <label className="field">
            <span className="field-label">Fuente</span>
            <input value={source} onChange={(event) => onSourceChange(event.target.value)} />
          </label>
          <label className="field">
            <span className="field-label">Nota (opcional)</span>
            <input
              placeholder="Tasa diaria publicada"
              value={notes}
              onChange={(event) => onNotesChange(event.target.value)}
            />
          </label>
        </div>

        <div className="rate-actions">
          <button
            className={`button button--primary${isSaving ? " button--loading" : ""}`}
            data-tutorial="save-rate"
            type="button"
            disabled={!canSave}
            onClick={onSave}
          >
            {isSaving ? (
              <>
                <span className="button-spinner" aria-hidden="true" />
                <span>Guardando la tasa...</span>
              </>
            ) : (
              "Guardar tasa diaria"
            )}
          </button>
        </div>

        <p id="rounding-policy" className="policy-note">
          Política de redondeo: USD x tasa usa aritmética decimal y luego redondea VES de mitad
          hacia arriba a dos decimales. Los valores guardados y sincronizados nunca usan aritmética
          de punto flotante.
        </p>
        <p aria-live="polite" aria-atomic="true" className="sr-only">
          {previewDescription}
        </p>
      </div>
    </section>
  );
}
