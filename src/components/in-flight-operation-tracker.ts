export interface InFlightOperationTracker {
  activeIds: Set<string>;
}

export function createInFlightOperationTracker(): InFlightOperationTracker {
  return { activeIds: new Set() };
}

export function beginTrackedOperation(
  tracker: InFlightOperationTracker,
  operationId: string,
): boolean {
  if (tracker.activeIds.has(operationId)) return false;
  tracker.activeIds.add(operationId);
  return true;
}

export function finishTrackedOperation(
  tracker: InFlightOperationTracker,
  operationId: string,
): void {
  tracker.activeIds.delete(operationId);
}

export function hasTrackedOperation(
  tracker: InFlightOperationTracker,
  operationId: string,
): boolean {
  return tracker.activeIds.has(operationId);
}

export function getTrackedOperationCount(tracker: InFlightOperationTracker): number {
  return tracker.activeIds.size;
}
