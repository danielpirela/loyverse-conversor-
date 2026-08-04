import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const dashboardSource = readFileSync(
  fileURLToPath(new URL("pricing-dashboard.tsx", import.meta.url)),
  "utf8",
);

describe("workflow tutorial production operation gating", () => {
  it("maps reactive aggregate saves, durable run state, and running display progress", () => {
    expect(dashboardSource).toContain("activeItemSaveCount,");
    expect(dashboardSource).toContain("activeLockSaveCount,");
    expect(dashboardSource).toContain(
      "hasUnresolvedSyncRun: hasUnresolvedSyncRun(syncRunGateState)",
    );
    expect(dashboardSource).toContain('hasRunningSyncProgress: syncProgress?.status === "running"');
    expect(dashboardSource).not.toContain("savingItemId,\n    savingLockItemId,");
  });

  it("starts and finishes every item and lock request through aggregate tracking", () => {
    expect(dashboardSource.match(/if \(!beginItemSaveOperation\(itemId\)\)/g)).toHaveLength(2);
    expect(dashboardSource.match(/finishItemSaveOperation\(itemId\);/g)).toHaveLength(2);
    expect(dashboardSource.match(/if \(!beginLockSaveOperation\(itemId\)\)/g)).toHaveLength(1);
    expect(dashboardSource.match(/finishLockSaveOperation\(itemId\);/g)).toHaveLength(1);
  });

  it("records server, begin, progress, terminal, and abort evidence independently of display reset", () => {
    expect(dashboardSource).toContain("useState(createSyncRunGateState)");
    expect(dashboardSource).toContain('type: "dashboard-evidence"');
    expect(dashboardSource).toContain('type: "run-began"');
    expect(dashboardSource).toContain('type: "progress-observed"');
    expect(dashboardSource).toContain('type: "abort-succeeded"');

    const displayResetIndex = dashboardSource.indexOf("setSyncProgress(null)");
    const displayResetSource = dashboardSource.slice(displayResetIndex, displayResetIndex + 180);
    expect(displayResetIndex).toBeGreaterThan(-1);
    expect(displayResetSource).not.toContain("recordSyncRunGateEvent");
    expect(displayResetSource).not.toContain("setSyncRunGateState");
  });
});
