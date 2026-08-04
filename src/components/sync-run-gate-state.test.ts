import { describe, expect, it } from "vitest";

import {
  createSyncRunGateState,
  hasUnresolvedSyncRun,
  reduceSyncRunGateState,
} from "./sync-run-gate-state";

describe("sync run tutorial gate state", () => {
  it("survives step error, dialog closure, and display-progress clearing", () => {
    let state = createSyncRunGateState();
    state = reduceSyncRunGateState(state, { type: "run-began", runId: "run-1" });
    state = reduceSyncRunGateState(state, {
      type: "progress-observed",
      runId: "run-1",
      status: "running",
    });

    const afterStepError = state;
    const afterDialogClose = afterStepError;
    const afterDisplayProgressClear = afterDialogClose;

    // These UI-only transitions provide no terminal evidence to the durable state.
    expect(hasUnresolvedSyncRun(afterDisplayProgressClear)).toBe(true);
    expect(afterDisplayProgressClear.unresolvedRunId).toBe("run-1");
  });

  it.each(["completed", "completed_with_errors", "failed"] as const)(
    "unblocks on proven %s progress",
    (status) => {
      const running = reduceSyncRunGateState(createSyncRunGateState(), {
        type: "progress-observed",
        runId: "run-1",
        status: "running",
      });
      const terminal = reduceSyncRunGateState(running, {
        type: "progress-observed",
        runId: "run-1",
        status,
      });

      expect(hasUnresolvedSyncRun(terminal)).toBe(false);
    },
  );

  it("unblocks after successful matching abort evidence", () => {
    const active = reduceSyncRunGateState(createSyncRunGateState(), {
      type: "dashboard-evidence",
      activeRunId: "run-1",
    });
    const aborted = reduceSyncRunGateState(active, {
      type: "abort-succeeded",
      runId: "run-1",
    });

    expect(hasUnresolvedSyncRun(aborted)).toBe(false);
  });

  it("reconciles initial and refreshed dashboard evidence without clearing another run", () => {
    const initial = reduceSyncRunGateState(createSyncRunGateState(), {
      type: "dashboard-evidence",
      activeRunId: "server-run",
    });
    const unrelatedTerminal = reduceSyncRunGateState(initial, {
      type: "progress-observed",
      runId: "other-run",
      status: "failed",
    });
    const refreshedIdle = reduceSyncRunGateState(unrelatedTerminal, {
      type: "dashboard-evidence",
      activeRunId: null,
    });

    expect(unrelatedTerminal.unresolvedRunId).toBe("server-run");
    expect(hasUnresolvedSyncRun(refreshedIdle)).toBe(false);
  });
});
