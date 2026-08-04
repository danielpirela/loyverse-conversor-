import { describe, expect, it, vi } from "vitest";

import { WORKFLOW_TUTORIAL_STEPS } from "./workflow-tutorial-content";
import {
  createWorkflowTutorialRecord,
  createWorkflowTutorialSessionGuard,
  getWorkflowTutorialManualOpenStep,
  readWorkflowTutorialRecord,
  resolveWorkflowTutorialStartup,
  WORKFLOW_TUTORIAL_STORAGE_KEY,
  type WorkflowTutorialStorage,
  writeWorkflowTutorialRecord,
} from "./workflow-tutorial-storage";

function storageWith(value: string | null) {
  return {
    getItem: vi.fn((_key: string) => value),
    setItem: vi.fn((_key: string, _value: string) => {}),
  };
}

describe("workflow tutorial storage", () => {
  it("uses the current versioned key and imports without browser globals", () => {
    expect(WORKFLOW_TUTORIAL_STORAGE_KEY).toBe("loyverse-conversor:workflow-tutorial:v1");
    expect(typeof window).toBe("undefined");
  });

  it("treats absent storage as first-time once per in-memory session", () => {
    const guard = createWorkflowTutorialSessionGuard();

    expect(
      resolveWorkflowTutorialStartup(readWorkflowTutorialRecord(storageWith(null)), guard),
    ).toEqual({
      stepId: WORKFLOW_TUTORIAL_STEPS[0].id,
      shouldAutoOpen: true,
    });
    expect(resolveWorkflowTutorialStartup(null, guard).shouldAutoOpen).toBe(false);
  });

  it("resumes a valid in-progress record without auto-opening", () => {
    const record = createWorkflowTutorialRecord("find-incomplete");
    const storage = storageWith(JSON.stringify(record));

    expect(readWorkflowTutorialRecord(storage)).toEqual(record);
    expect(resolveWorkflowTutorialStartup(record, createWorkflowTutorialSessionGuard())).toEqual({
      stepId: "find-incomplete",
      shouldAutoOpen: false,
    });
    expect(getWorkflowTutorialManualOpenStep(record)).toBe("find-incomplete");
  });

  it("restarts a completed tutorial at step one", () => {
    const record = createWorkflowTutorialRecord("recover-safely", "completed");

    expect(resolveWorkflowTutorialStartup(record, createWorkflowTutorialSessionGuard())).toEqual({
      stepId: "panel-ready",
      shouldAutoOpen: false,
    });
    expect(getWorkflowTutorialManualOpenStep(record)).toBe("panel-ready");
  });

  it.each([
    "not-json",
    JSON.stringify({ status: "seen", lastStepId: "daily-rate" }),
    JSON.stringify({ status: "in-progress", lastStepId: "old-version-step" }),
    JSON.stringify({ status: "completed" }),
  ])("rejects malformed or obsolete records", (value) => {
    expect(readWorkflowTutorialRecord(storageWith(value))).toBeNull();
  });

  it("survives read, serialization, and quota failures", () => {
    const throwingRead: WorkflowTutorialStorage = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: vi.fn(),
    };
    const throwingWrite: WorkflowTutorialStorage = {
      getItem: vi.fn(() => null),
      setItem: () => {
        throw new Error("quota");
      },
    };

    expect(readWorkflowTutorialRecord(throwingRead)).toBeNull();
    expect(
      writeWorkflowTutorialRecord(throwingWrite, createWorkflowTutorialRecord("daily-rate")),
    ).toBe(false);
    expect(writeWorkflowTutorialRecord(null, createWorkflowTutorialRecord("daily-rate"))).toBe(
      false,
    );
  });

  it("writes progress and completion records without changing their version key", () => {
    const storage = storageWith(null);
    const progress = createWorkflowTutorialRecord("save-usd-values");
    const completion = createWorkflowTutorialRecord("recover-safely", "completed");

    expect(writeWorkflowTutorialRecord(storage, progress)).toBe(true);
    expect(writeWorkflowTutorialRecord(storage, completion)).toBe(true);
    expect(storage.setItem).toHaveBeenNthCalledWith(
      1,
      WORKFLOW_TUTORIAL_STORAGE_KEY,
      JSON.stringify(progress),
    );
    expect(storage.setItem).toHaveBeenNthCalledWith(
      2,
      WORKFLOW_TUTORIAL_STORAGE_KEY,
      JSON.stringify(completion),
    );
  });
});
