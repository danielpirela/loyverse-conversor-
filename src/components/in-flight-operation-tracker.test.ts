import { describe, expect, it } from "vitest";

import {
  beginTrackedOperation,
  createInFlightOperationTracker,
  finishTrackedOperation,
  getTrackedOperationCount,
  hasTrackedOperation,
} from "./in-flight-operation-tracker";

describe("in-flight operation tracker", () => {
  it("keeps an older request active when the newest request finishes first", () => {
    const tracker = createInFlightOperationTracker();

    expect(beginTrackedOperation(tracker, "older")).toBe(true);
    expect(beginTrackedOperation(tracker, "newer")).toBe(true);
    expect(getTrackedOperationCount(tracker)).toBe(2);

    finishTrackedOperation(tracker, "newer");
    expect(getTrackedOperationCount(tracker)).toBe(1);
    expect(hasTrackedOperation(tracker, "older")).toBe(true);

    finishTrackedOperation(tracker, "older");
    expect(getTrackedOperationCount(tracker)).toBe(0);
  });

  it("rejects a duplicate operation for the same item without inflating the count", () => {
    const tracker = createInFlightOperationTracker();

    expect(beginTrackedOperation(tracker, "item-1")).toBe(true);
    expect(beginTrackedOperation(tracker, "item-1")).toBe(false);
    expect(getTrackedOperationCount(tracker)).toBe(1);

    finishTrackedOperation(tracker, "item-1");
    finishTrackedOperation(tracker, "item-1");
    expect(getTrackedOperationCount(tracker)).toBe(0);
  });
});
