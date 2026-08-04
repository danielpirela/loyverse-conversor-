import {
  WORKFLOW_TUTORIAL_STEP_IDS,
  type WorkflowTutorialStepId,
} from "./workflow-tutorial-content";

export const WORKFLOW_TUTORIAL_STORAGE_KEY = "loyverse-conversor:workflow-tutorial:v1";

export interface WorkflowTutorialRecord {
  status: "in-progress" | "completed";
  lastStepId: WorkflowTutorialStepId;
}

export interface WorkflowTutorialStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface WorkflowTutorialSessionGuard {
  claimAutoOpen(): boolean;
}

export interface WorkflowTutorialStartup {
  stepId: WorkflowTutorialStepId;
  shouldAutoOpen: boolean;
}

const stepIds = new Set<string>(WORKFLOW_TUTORIAL_STEP_IDS);

export function isWorkflowTutorialRecord(value: unknown): value is WorkflowTutorialRecord {
  if (typeof value !== "object" || value === null) return false;

  const record = value as Record<string, unknown>;
  return (
    (record.status === "in-progress" || record.status === "completed") &&
    typeof record.lastStepId === "string" &&
    stepIds.has(record.lastStepId)
  );
}

export function readWorkflowTutorialRecord(
  storage: WorkflowTutorialStorage | null,
): WorkflowTutorialRecord | null {
  if (storage === null) return null;

  try {
    const rawValue = storage.getItem(WORKFLOW_TUTORIAL_STORAGE_KEY);
    if (rawValue === null) return null;

    const parsedValue: unknown = JSON.parse(rawValue);
    return isWorkflowTutorialRecord(parsedValue) ? parsedValue : null;
  } catch {
    return null;
  }
}

export function writeWorkflowTutorialRecord(
  storage: WorkflowTutorialStorage | null,
  record: WorkflowTutorialRecord,
): boolean {
  if (storage === null) return false;

  try {
    storage.setItem(WORKFLOW_TUTORIAL_STORAGE_KEY, JSON.stringify(record));
    return true;
  } catch {
    return false;
  }
}

export function createWorkflowTutorialRecord(
  lastStepId: WorkflowTutorialStepId,
  status: WorkflowTutorialRecord["status"] = "in-progress",
): WorkflowTutorialRecord {
  return { status, lastStepId };
}

export function createWorkflowTutorialSessionGuard(): WorkflowTutorialSessionGuard {
  let autoOpenClaimed = false;

  return {
    claimAutoOpen(): boolean {
      if (autoOpenClaimed) return false;
      autoOpenClaimed = true;
      return true;
    },
  };
}

export const workflowTutorialSessionGuard = createWorkflowTutorialSessionGuard();

export function resolveWorkflowTutorialStartup(
  record: WorkflowTutorialRecord | null,
  sessionGuard: WorkflowTutorialSessionGuard,
): WorkflowTutorialStartup {
  if (record !== null) {
    return {
      stepId: record.status === "completed" ? WORKFLOW_TUTORIAL_STEP_IDS[0] : record.lastStepId,
      shouldAutoOpen: false,
    };
  }

  return {
    stepId: WORKFLOW_TUTORIAL_STEP_IDS[0],
    shouldAutoOpen: sessionGuard.claimAutoOpen(),
  };
}

export function getWorkflowTutorialManualOpenStep(
  record: WorkflowTutorialRecord | null,
): WorkflowTutorialStepId {
  if (record?.status === "in-progress") return record.lastStepId;
  return WORKFLOW_TUTORIAL_STEP_IDS[0];
}
