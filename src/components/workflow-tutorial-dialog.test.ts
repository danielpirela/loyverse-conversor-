import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { WorkflowTutorialDialog } from "./workflow-tutorial-dialog";

describe("WorkflowTutorialDialog", () => {
  it("renders native labelled dialog navigation, progress, close, restart, and locator controls", () => {
    const markup = renderToStaticMarkup(
      createElement(WorkflowTutorialDialog, {
        open: false,
        stepId: "panel-ready",
        onStepChange: () => {},
        onClose: () => {},
        onComplete: () => {},
        onLocateTarget: () => null,
      }),
    );

    expect(markup).toContain("<dialog");
    expect(markup).toContain('aria-labelledby="workflow-tutorial-title"');
    expect(markup).toContain('aria-describedby="workflow-tutorial-description"');
    expect(markup).toContain("Paso 1 de 9");
    expect(markup).toContain("<progress");
    expect(markup).toContain("Anterior");
    expect(markup).toContain("Siguiente");
    expect(markup).toContain("Cerrar por ahora");
    expect(markup).toContain("Empezar desde el paso 1");
    expect(markup).toContain("Ir a esta sección");
    expect(markup).toContain("Qué hacer");
    expect(markup).toContain("Qué revisar");
    expect(markup).toContain("Si algo sale mal");
  });

  it("exposes no operational callback surface", () => {
    const source = WorkflowTutorialDialog.toString();

    expect(source).not.toContain("onImport");
    expect(source).not.toContain("onSave");
    expect(source).not.toContain("onApply");
    expect(source).not.toContain("onExport");
    expect(source).not.toContain("onSync");
    expect(source).not.toContain("onAbort");
  });

  it("shows one clear completion action on the final page", () => {
    const markup = renderToStaticMarkup(
      createElement(WorkflowTutorialDialog, {
        open: false,
        stepId: "recover-safely",
        onStepChange: () => {},
        onClose: () => {},
        onComplete: () => {},
        onLocateTarget: () => null,
      }),
    );

    expect(markup).toContain("Paso 9 de 9");
    expect(markup).toContain("Finalizar tutorial");
    expect(markup).not.toContain(">Siguiente<");
  });

  it("keeps mobile visual order aligned with DOM and tab order", () => {
    const markup = renderToStaticMarkup(
      createElement(WorkflowTutorialDialog, {
        open: false,
        stepId: "daily-rate",
        onStepChange: () => {},
        onClose: () => {},
        onComplete: () => {},
        onLocateTarget: () => null,
      }),
    );
    const previousIndex = markup.indexOf("Anterior");
    const closeIndex = markup.indexOf("Cerrar por ahora");
    const nextIndex = markup.indexOf("Siguiente");
    const styles = readFileSync(fileURLToPath(new URL("../styles.css", import.meta.url)), "utf8");
    const mobilePrimaryRule = styles.match(
      /\.workflow-tutorial-dialog__footer \.button--primary\s*\{([^}]*)\}/,
    )?.[1];

    expect(previousIndex).toBeGreaterThan(-1);
    expect(previousIndex).toBeLessThan(closeIndex);
    expect(closeIndex).toBeLessThan(nextIndex);
    expect(mobilePrimaryRule).toContain("grid-column: 1 / -1");
    expect(mobilePrimaryRule).not.toContain("grid-row");
    expect(mobilePrimaryRule).not.toContain("order:");
  });
});
