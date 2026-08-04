import type { WorkflowTutorialTarget } from "./workflow-tutorial-content";

export interface ResolvedWorkflowTutorialTarget<T> {
  id: WorkflowTutorialTarget;
  target: T;
}

export function resolveFirstUsableWorkflowTutorialTarget<T>(
  targetIds: readonly WorkflowTutorialTarget[],
  resolveTarget: (targetId: WorkflowTutorialTarget) => T | null,
): ResolvedWorkflowTutorialTarget<T> | null {
  for (const targetId of targetIds) {
    const target = resolveTarget(targetId);
    if (target !== null) return { id: targetId, target };
  }

  return null;
}
