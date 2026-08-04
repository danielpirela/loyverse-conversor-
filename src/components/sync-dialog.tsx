import { useEffect, useRef } from "react";

import type { SyncProgress } from "../shared/contracts";

interface SyncDialogProps {
  open: boolean;
  readyItems: number;
  rateDate: string;
  rate: string;
  isSyncing: boolean;
  progress: SyncProgress | null;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
}

export function SyncDialog({
  open,
  readyItems,
  rateDate,
  rate,
  isSyncing,
  progress,
  onOpenChange,
  onConfirm,
}: SyncDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    }

    if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const failedOutcomes = progress?.outcomes.filter((outcome) => outcome.outcome === "failed") ?? [];
  const isComplete = progress !== null && progress.status !== "running";

  return (
    <dialog
      ref={dialogRef}
      aria-describedby="sync-dialog-description"
      aria-labelledby="sync-dialog-title"
      className="sync-dialog"
      onCancel={(event) => {
        if (isSyncing) {
          event.preventDefault();
          return;
        }

        onOpenChange(false);
      }}
      onClose={() => {
        if (!isSyncing) {
          onOpenChange(false);
        }
      }}
    >
      <header className="sync-dialog__bar">
        <div>
          <p className="section-kicker">Confirmación final</p>
          <h2 id="sync-dialog-title">¿Publicar los valores calculados en VES?</h2>
        </div>
        {!isSyncing ? (
          <button
            aria-label="Cerrar diálogo de confirmación"
            className="sync-dialog__close"
            type="button"
            onClick={() => onOpenChange(false)}
          >
            Cerrar
          </button>
        ) : null}
      </header>

      <div className="sync-dialog__body">
        <div className="sync-manifest">
          <dl className="sync-manifest__facts">
            <div>
              <dt>Variantes listas</dt>
              <dd>{readyItems}</dd>
            </div>
            <div>
              <dt>Fecha de la tasa guardada</dt>
              <dd>{rateDate}</dd>
            </div>
          </dl>
          <div className="rate-docket">
            <span className="rate-docket__label">Instantánea de la tasa</span>
            <p className="rate-docket__value">1 USD = {rate} VES</p>
          </div>
          <p id="sync-dialog-description" className="sync-warning">
            El servidor envía un elemento de Loyverse a la vez y registra el resultado de cada
            variante. No vuelve a intentar automáticamente un resultado incierto de POST.
          </p>
        </div>

        {progress ? (
          <div
            aria-live="polite"
            aria-atomic="true"
            className="sync-progress"
            data-tutorial="sync-progress"
          >
            <div className="sync-progress__heading">
              <span>{isComplete ? "Resultado de sincronización" : "Publicación secuencial"}</span>
              <span>
                {progress.processedReadyItems}/{progress.readyItems}
              </span>
            </div>
            <progress
              aria-label={`${progress.processedReadyItems} de ${progress.readyItems} variantes listas procesadas`}
              max={Math.max(progress.readyItems, 1)}
              value={progress.processedReadyItems}
            />
            <div className="outcome-register">
              <div>
                <strong>{progress.succeededItems}</strong>
                <span>Exitosos</span>
              </div>
              <div>
                <strong>{progress.failedItems}</strong>
                <span>Fallidos</span>
              </div>
              <div>
                <strong>{progress.skippedItems}</strong>
                <span>Omitidos</span>
              </div>
            </div>
          </div>
        ) : null}

        {failedOutcomes.length > 0 ? (
          <section aria-labelledby="failure-register-title" className="failure-register">
            <h3 id="failure-register-title">Revisar antes de volver a intentar</h3>
            <ul>
              {failedOutcomes.slice(0, 4).map((outcome) => (
                <li key={outcome.catalogItemId}>
                  {outcome.productName}
                  {outcome.variantName ? ` - ${outcome.variantName}` : ""}:{" "}
                  {outcome.message ?? "Requiere revisión manual."}
                </li>
              ))}
            </ul>
            {failedOutcomes.length > 4 ? (
              <p>
                Hay {failedOutcomes.length - 4} elemento(s) adicional(es) que requieren revisión.
              </p>
            ) : null}
            <p>
              Primero confirme el valor real en Loyverse cuando la respuesta sea incierta y luego
              inicie una nueva sincronización solo para los valores que pretende aplicar otra vez.
            </p>
          </section>
        ) : null}

        <div className="sync-dialog__actions">
          <button
            className="button button--secondary"
            type="button"
            disabled={isSyncing}
            onClick={() => onOpenChange(false)}
          >
            {isComplete ? "Cerrar" : "Cancelar"}
          </button>
          {!isComplete ? (
            <button
              className="button button--primary"
              type="button"
              disabled={isSyncing}
              onClick={onConfirm}
            >
              {isSyncing ? "Sincronizando con Loyverse..." : "Sincronizar con Loyverse"}
            </button>
          ) : null}
        </div>
      </div>
    </dialog>
  );
}
