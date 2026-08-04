import { describe, expect, it } from "vitest";

import {
  getWorkflowTutorialAvailability,
  type WorkflowTutorialActivityState,
} from "./workflow-tutorial-availability";

const idleState: WorkflowTutorialActivityState = {
  isImporting: false,
  isSavingRate: false,
  activeItemSaveCount: 0,
  activeLockSaveCount: 0,
  isCatalogPdfExporting: false,
  applyingCategoryMarkup: null,
  isCategoryMarkupDialogOpen: false,
  isSyncing: false,
  hasUnresolvedSyncRun: false,
  hasRunningSyncProgress: false,
  isSyncDialogOpen: false,
  hasActiveSyncRun: false,
};

describe("workflow tutorial availability", () => {
  it("allows opening only when every tracked operation is idle", () => {
    expect(getWorkflowTutorialAvailability(idleState)).toEqual({
      isBlocked: false,
      message: null,
    });
  });

  it.each([
    ["catalog import", { isImporting: true }],
    ["rate save", { isSavingRate: true }],
    ["item save", { activeItemSaveCount: 1 }],
    ["lock save", { activeLockSaveCount: 1 }],
    ["catalog PDF export", { isCatalogPdfExporting: true }],
    ["category apply", { applyingCategoryMarkup: "Bebidas" }],
    ["category dialog", { isCategoryMarkupDialogOpen: true }],
    ["sync", { isSyncing: true }],
    ["unresolved sync run", { hasUnresolvedSyncRun: true }],
    ["running sync progress", { hasRunningSyncProgress: true }],
    ["sync dialog", { isSyncDialogOpen: true }],
    ["active sync recovery", { hasActiveSyncRun: true }],
  ] satisfies ReadonlyArray<[string, Partial<WorkflowTutorialActivityState>]>)(
    "blocks during %s with a recovery message",
    (_label, activeState) => {
      const availability = getWorkflowTutorialAvailability({ ...idleState, ...activeState });

      expect(availability.isBlocked).toBe(true);
      if (!availability.isBlocked) throw new Error("Expected the tutorial entry to be blocked.");
      expect(availability.message).toMatch(/(Espere|Cierre|Revise)/);
      expect(availability.message.length).toBeGreaterThan(35);
    },
  );

  it("blocks retained running progress independently and unblocks after completion", () => {
    const retainedRunningProgress = getWorkflowTutorialAvailability({
      ...idleState,
      isSyncing: false,
      isSyncDialogOpen: false,
      hasRunningSyncProgress: true,
    });
    const completedProgress = getWorkflowTutorialAvailability({
      ...idleState,
      isSyncing: false,
      isSyncDialogOpen: false,
      hasRunningSyncProgress: false,
    });

    expect(retainedRunningProgress.isBlocked).toBe(true);
    expect(completedProgress).toEqual({ isBlocked: false, message: null });
  });

  it("keeps an unresolved run blocked after every display flag is cleared", () => {
    const availability = getWorkflowTutorialAvailability({
      ...idleState,
      isSyncing: false,
      isSyncDialogOpen: false,
      hasRunningSyncProgress: false,
      hasUnresolvedSyncRun: true,
    });

    expect(availability.isBlocked).toBe(true);
    if (!availability.isBlocked) throw new Error("Expected unresolved sync gating.");
    expect(availability.message).toContain("resultado todavía no es terminal");
  });

  it("stays blocked until the final overlapping request finishes", () => {
    expect(
      getWorkflowTutorialAvailability({ ...idleState, activeItemSaveCount: 2 }).isBlocked,
    ).toBe(true);
    expect(
      getWorkflowTutorialAvailability({ ...idleState, activeItemSaveCount: 1 }).isBlocked,
    ).toBe(true);
    expect(
      getWorkflowTutorialAvailability({ ...idleState, activeItemSaveCount: 0 }).isBlocked,
    ).toBe(false);

    expect(
      getWorkflowTutorialAvailability({ ...idleState, activeLockSaveCount: 2 }).isBlocked,
    ).toBe(true);
    expect(
      getWorkflowTutorialAvailability({ ...idleState, activeLockSaveCount: 1 }).isBlocked,
    ).toBe(true);
    expect(
      getWorkflowTutorialAvailability({ ...idleState, activeLockSaveCount: 0 }).isBlocked,
    ).toBe(false);
  });
});
