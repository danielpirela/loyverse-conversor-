import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { WorkflowTutorialEntry } from "./workflow-tutorial-entry";

describe("WorkflowTutorialEntry", () => {
  it("keeps a blocked entry focusable and exposes a visible recovery explanation", () => {
    const markup = renderToStaticMarkup(
      createElement(WorkflowTutorialEntry, {
        availability: {
          isBlocked: true,
          message: "Espere a que termine la importación del catálogo para abrir la guía.",
        },
        className: "button button--secondary",
        descriptionId: "tutorial-blocked-reason",
        onOpen: () => {},
      }),
    );

    expect(markup).toContain('aria-disabled="true"');
    expect(markup).toContain('aria-describedby="tutorial-blocked-reason"');
    expect(markup).toContain('id="tutorial-blocked-reason"');
    expect(markup).toContain("Espere a que termine la importación");
    expect(markup).not.toContain(" disabled");
  });

  it("omits blocking semantics when the guide is available", () => {
    const markup = renderToStaticMarkup(
      createElement(WorkflowTutorialEntry, {
        availability: { isBlocked: false, message: null },
        className: "button button--secondary",
        descriptionId: "tutorial-blocked-reason",
        onOpen: () => {},
      }),
    );

    expect(markup).not.toContain("aria-disabled");
    expect(markup).not.toContain("aria-describedby");
    expect(markup).not.toContain('id="tutorial-blocked-reason"');
  });

  it("is used by both ready and error dashboard entry points", () => {
    const dashboardSource = readFileSync(
      fileURLToPath(new URL("pricing-dashboard.tsx", import.meta.url)),
      "utf8",
    );

    expect(dashboardSource.match(/<WorkflowTutorialEntry/g)).toHaveLength(2);
    expect(dashboardSource).toContain('descriptionId="error-tutorial-entry-status"');
    expect(dashboardSource).toContain('descriptionId="header-tutorial-entry-status"');
    expect(dashboardSource).not.toContain("disabled={tutorialOpeningBlocked}");
  });
});
