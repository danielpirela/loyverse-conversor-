import { useEffect, useRef, useState } from "react";

import {
  getNextWorkflowTutorialStepId,
  getPreviousWorkflowTutorialStepId,
  getWorkflowTutorialStep,
  getWorkflowTutorialStepIndex,
  WORKFLOW_TUTORIAL_STEPS,
  type WorkflowTutorialStepId,
  type WorkflowTutorialTarget,
} from "./workflow-tutorial-content";

interface WorkflowTutorialDialogProps {
  open: boolean;
  stepId: WorkflowTutorialStepId;
  onStepChange: (stepId: WorkflowTutorialStepId) => void;
  onClose: () => void;
  onComplete: () => void;
  onLocateTarget: (targets: readonly WorkflowTutorialTarget[]) => string | null;
}

export function WorkflowTutorialDialog({
  open,
  stepId,
  onStepChange,
  onClose,
  onComplete,
  onLocateTarget,
}: WorkflowTutorialDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const [locatorMessage, setLocatorMessage] = useState<string | null>(null);
  const stepIndex = getWorkflowTutorialStepIndex(stepId);
  const step = getWorkflowTutorialStep(stepId);
  const isFirstStep = stepIndex === 0;
  const isFinalStep = stepIndex === WORKFLOW_TUTORIAL_STEPS.length - 1;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  useEffect(() => {
    if (!open) return;

    bodyRef.current?.scrollTo({ top: 0 });
    titleRef.current?.focus({ preventScroll: true });
    setLocatorMessage(null);
  }, [open, stepId]);

  function handleLocateTarget(): void {
    const message = onLocateTarget(step.targets);
    if (message !== null) setLocatorMessage(message);
  }

  return (
    <dialog
      ref={dialogRef}
      aria-describedby="workflow-tutorial-description"
      aria-labelledby="workflow-tutorial-title"
      className="workflow-tutorial-dialog"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClose={() => {
        if (open) onClose();
      }}
    >
      <div className="workflow-tutorial-dialog__surface">
        <header className="workflow-tutorial-dialog__header">
          <div>
            <p className="workflow-tutorial-dialog__eyebrow">Guía de operación segura</p>
            <h2 ref={titleRef} id="workflow-tutorial-title" tabIndex={-1}>
              {step.title}
            </h2>
            <p id="workflow-tutorial-description">
              Avance a su ritmo. Esta guía explica el proceso sin ejecutar ni guardar cambios.
            </p>
          </div>
          <button
            className="workflow-tutorial-dialog__restart"
            type="button"
            disabled={isFirstStep}
            onClick={() => onStepChange(WORKFLOW_TUTORIAL_STEPS[0].id)}
          >
            Empezar desde el paso 1
          </button>
        </header>

        <div className="workflow-tutorial-dialog__progress">
          <p aria-live="polite">
            Paso {stepIndex + 1} de {WORKFLOW_TUTORIAL_STEPS.length}
          </p>
          <progress
            aria-label={`Paso ${stepIndex + 1} de ${WORKFLOW_TUTORIAL_STEPS.length}`}
            max={WORKFLOW_TUTORIAL_STEPS.length}
            value={stepIndex + 1}
          />
        </div>

        <div className="workflow-tutorial-dialog__layout">
          <nav aria-label="Pasos del tutorial" className="workflow-tutorial-dialog__step-list">
            <ol>
              {WORKFLOW_TUTORIAL_STEPS.map((tutorialStep, index) => (
                <li
                  key={tutorialStep.id}
                  aria-current={tutorialStep.id === step.id ? "step" : undefined}
                  className={tutorialStep.id === step.id ? "is-current" : undefined}
                >
                  <span>{index + 1}</span>
                  <span>{tutorialStep.title}</span>
                </li>
              ))}
            </ol>
          </nav>

          <div ref={bodyRef} className="workflow-tutorial-dialog__body">
            <span className="workflow-tutorial-dialog__requirement">{step.requirement}</span>

            <div className="workflow-tutorial-dialog__sections">
              {step.sections.map((section) => (
                <section key={section.title}>
                  <h3>{section.title}</h3>
                  <ul>
                    {section.items.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>

            {step.checklist ? (
              <section
                className="workflow-tutorial-dialog__checklist"
                aria-labelledby="safe-checklist-title"
              >
                <h3 id="safe-checklist-title">Lista final en orden</h3>
                <p>{step.checklist.join(" → ")}</p>
              </section>
            ) : null}

            <div className="workflow-tutorial-dialog__locator">
              <button
                className="button button--secondary"
                type="button"
                onClick={handleLocateTarget}
              >
                Ir a esta sección
              </button>
              {locatorMessage ? (
                <p aria-live="polite" role="status">
                  {locatorMessage}
                </p>
              ) : null}
            </div>
          </div>
        </div>

        <footer className="workflow-tutorial-dialog__footer">
          <button
            className="button button--secondary"
            type="button"
            disabled={isFirstStep}
            onClick={() => onStepChange(getPreviousWorkflowTutorialStepId(step.id))}
          >
            Anterior
          </button>
          <button className="button button--quiet" type="button" onClick={onClose}>
            Cerrar por ahora
          </button>
          <button
            className="button button--primary"
            type="button"
            onClick={() => {
              if (isFinalStep) {
                onComplete();
              } else {
                onStepChange(getNextWorkflowTutorialStepId(step.id));
              }
            }}
          >
            {isFinalStep ? "Finalizar tutorial" : "Siguiente"}
          </button>
        </footer>
      </div>
    </dialog>
  );
}
