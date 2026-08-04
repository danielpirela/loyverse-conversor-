import type { SyncRunStatus } from "../shared/contracts";

export interface SyncRunGateState {
  unresolvedRunId: string | null;
}

export type SyncRunGateEvent =
  | { type: "dashboard-evidence"; activeRunId: string | null }
  | { type: "run-began"; runId: string }
  | { type: "progress-observed"; runId: string; status: SyncRunStatus }
  | { type: "abort-succeeded"; runId: string };

export function createSyncRunGateState(): SyncRunGateState {
  return { unresolvedRunId: null };
}

export function reduceSyncRunGateState(
  state: SyncRunGateState,
  event: SyncRunGateEvent,
): SyncRunGateState {
  if (event.type === "dashboard-evidence") {
    return { unresolvedRunId: event.activeRunId };
  }

  if (event.type === "abort-succeeded") {
    return state.unresolvedRunId === event.runId ? createSyncRunGateState() : state;
  }

  if (event.type === "run-began") {
    return { unresolvedRunId: event.runId };
  }

  if (event.status === "running") {
    return { unresolvedRunId: event.runId };
  }

  if (state.unresolvedRunId !== null && state.unresolvedRunId !== event.runId) {
    return state;
  }

  return createSyncRunGateState();
}

export function hasUnresolvedSyncRun(state: SyncRunGateState): boolean {
  return state.unresolvedRunId !== null;
}
