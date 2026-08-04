import { describe, expect, it, vi } from "vitest";

import { resolveFirstUsableWorkflowTutorialTarget } from "./workflow-tutorial-target";

describe("workflow tutorial target fallback", () => {
  it("uses the first usable target without evaluating later fallbacks", () => {
    const resolver = vi.fn((targetId: string) =>
      targetId === "sync-open" ? { name: "sync action" } : { name: "review section" },
    );

    expect(
      resolveFirstUsableWorkflowTutorialTarget(["sync-open", "readiness-review"], resolver),
    ).toEqual({ id: "sync-open", target: { name: "sync action" } });
    expect(resolver).toHaveBeenCalledTimes(1);
  });

  it("falls back in declared order and returns null when none are usable", () => {
    expect(
      resolveFirstUsableWorkflowTutorialTarget(["sync-open", "readiness-review"], (targetId) =>
        targetId === "readiness-review" ? { name: "review section" } : null,
      ),
    ).toEqual({ id: "readiness-review", target: { name: "review section" } });
    expect(
      resolveFirstUsableWorkflowTutorialTarget(["catalog-filter-toggle", "catalog"], () => null),
    ).toBeNull();
  });
});
