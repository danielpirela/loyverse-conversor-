import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const dashboardSource = readFileSync(
  fileURLToPath(new URL("pricing-dashboard.tsx", import.meta.url)),
  "utf8",
);

describe("workflow tutorial locator contract", () => {
  it("checks connection, computed visibility, geometry, and disabled states", () => {
    expect(dashboardSource).toContain("element.isConnected");
    expect(dashboardSource).toContain("window.getComputedStyle(element)");
    expect(dashboardSource).toContain('style.display === "none"');
    expect(dashboardSource).toContain('style.visibility === "hidden"');
    expect(dashboardSource).toContain("element.getClientRects()");
    expect(dashboardSource).toContain(":disabled, [aria-disabled='true']");
  });

  it("resolves a usable target before closing the tutorial", () => {
    const locatorStart = dashboardSource.indexOf("function handleLocateTutorialTarget");
    const locatorEnd = dashboardSource.indexOf("function applyDashboardData", locatorStart);
    const locatorSource = dashboardSource.slice(locatorStart, locatorEnd);

    expect(locatorSource.indexOf("resolveFirstUsableWorkflowTutorialTarget")).toBeGreaterThan(-1);
    expect(locatorSource.indexOf("resolvedTarget === null")).toBeGreaterThan(-1);
    expect(locatorSource.indexOf("handleCloseTutorial();")).toBeGreaterThan(
      locatorSource.indexOf("resolvedTarget === null"),
    );
    expect(locatorSource).not.toContain(".click(");
  });
});
