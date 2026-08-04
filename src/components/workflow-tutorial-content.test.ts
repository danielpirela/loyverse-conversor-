import { describe, expect, it } from "vitest";

import {
  getBoundedWorkflowTutorialStepId,
  getNextWorkflowTutorialStepId,
  getPreviousWorkflowTutorialStepId,
  getWorkflowTutorialStepIndex,
  WORKFLOW_TUTORIAL_STEPS,
  WORKFLOW_TUTORIAL_TARGETS,
} from "./workflow-tutorial-content";

describe("workflow tutorial content", () => {
  it("defines exactly nine ordered, unique, complete pages", () => {
    expect(WORKFLOW_TUTORIAL_STEPS).toHaveLength(9);
    expect(new Set(WORKFLOW_TUTORIAL_STEPS.map((step) => step.id))).toHaveLength(9);

    for (const step of WORKFLOW_TUTORIAL_STEPS) {
      expect(step.title.length).toBeGreaterThan(0);
      expect(step.sections.map((section) => section.title)).toEqual([
        "Qué hacer",
        "Qué revisar",
        "Si algo sale mal",
      ]);
      expect(step.sections.every((section) => section.items.length > 0)).toBe(true);
      expect(step.targets.length).toBeGreaterThan(0);
      for (const target of step.targets) expect(WORKFLOW_TUTORIAL_TARGETS).toContain(target);
    }
  });

  it("assigns the required, first-time, optional, and conditional labels", () => {
    expect(WORKFLOW_TUTORIAL_STEPS.map((step) => step.requirement)).toEqual([
      "Requerido",
      "Requerido",
      "Requerido la primera vez; opcional después",
      "Requerido",
      "Requerido",
      "Opcional",
      "Requerido",
      "Requerido",
      "Seguridad condicional",
    ]);
  });

  it("bounds navigation at the first and final pages", () => {
    const first = WORKFLOW_TUTORIAL_STEPS[0].id;
    const last = WORKFLOW_TUTORIAL_STEPS[8].id;

    expect(getPreviousWorkflowTutorialStepId(first)).toBe(first);
    expect(getNextWorkflowTutorialStepId(last)).toBe(last);
    expect(getBoundedWorkflowTutorialStepId(-50)).toBe(first);
    expect(getBoundedWorkflowTutorialStepId(50)).toBe(last);
    expect(getWorkflowTutorialStepIndex("unknown")).toBe(0);
  });

  it("keeps the final safety checklist in the required order", () => {
    expect(WORKFLOW_TUTORIAL_STEPS[8].checklist?.join(" → ")).toBe(
      "Tasa guardada → filtros revisados → USD guardado → vista previa comprobada → confirmación → resultados",
    );
  });

  it("describes Step 5 autosave and the safest immediate save accurately", () => {
    const step = WORKFLOW_TUTORIAL_STEPS[4];
    const copy = step.sections.flatMap((section) => section.items).join(" ");

    expect(copy).toContain("guardado automático");
    expect(copy).toContain("unos cinco segundos");
    expect(copy).toContain("también después de Aplicar");
    expect(copy).toContain("Guardar USD la guarda de inmediato");
    expect(copy).toContain("acción explícita más segura antes de continuar");
    expect(copy).not.toContain("solo calcula un borrador; no lo guarda");
  });

  it("uses safe ordered fallbacks for collapsed filters and a disabled sync action", () => {
    expect(WORKFLOW_TUTORIAL_STEPS[3].targets).toEqual(["catalog-filter-toggle", "catalog"]);
    expect(WORKFLOW_TUTORIAL_STEPS[7].targets).toEqual(["sync-open", "readiness-review"]);
  });
});
