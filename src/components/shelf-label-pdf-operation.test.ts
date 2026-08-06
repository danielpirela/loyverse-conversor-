import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { createPdfExportOperationCoordinator } from "./pdf-export-operation";

const dashboardSource = readFileSync(
  fileURLToPath(new URL("pricing-dashboard.tsx", import.meta.url)),
  "utf8",
);

interface Deferred {
  promise: Promise<void>;
  resolve(): void;
  reject(error: Error): void;
}

function createDeferred(): Deferred {
  let resolvePromise: (() => void) | undefined;
  let rejectPromise: ((error: Error) => void) | undefined;
  const promise = new Promise<void>((resolve, reject) => {
    resolvePromise = resolve;
    rejectPromise = reject;
  });

  return {
    promise,
    resolve() {
      if (!resolvePromise) throw new Error("Deferred promise was not initialized.");
      resolvePromise();
    },
    reject(error) {
      if (!rejectPromise) throw new Error("Deferred promise was not initialized.");
      rejectPromise(error);
    },
  };
}

describe("shelf-label PDF dashboard operation", () => {
  it("captures the all-products snapshot before the lazy browser export import", () => {
    const handlerStart = dashboardSource.indexOf("async function handleExportShelfLabelPdf");
    const handlerEnd = dashboardSource.indexOf("function handleDraftChange", handlerStart);
    const handler = dashboardSource.slice(handlerStart, handlerEnd);
    const snapshotIndex = handler.indexOf("createShelfLabelPdfSnapshot");
    const importIndex = handler.indexOf('await import("./shelf-label-pdf-export")');

    expect(handlerStart).toBeGreaterThan(-1);
    expect(handler).toContain("items: dashboard.data.catalogItems, drafts");
    expect(snapshotIndex).toBeGreaterThan(-1);
    expect(importIndex).toBeGreaterThan(snapshotIndex);
  });

  it("routes both dashboard PDF actions through the same coordinator", () => {
    expect(dashboardSource.match(/pdfExportOperations\.current\.run/g)).toHaveLength(2);
  });

  it("holds the shared lock until the active download operation settles", async () => {
    const coordinator = createPdfExportOperationCoordinator();
    const download = createDeferred();
    const firstOperation = vi.fn(async () => {
      await download.promise;
    });
    const blockedOperation = vi.fn(async () => {});

    const firstResult = coordinator.run(firstOperation);

    await expect(coordinator.run(blockedOperation)).resolves.toBe(false);
    expect(firstOperation).toHaveBeenCalledOnce();
    expect(blockedOperation).not.toHaveBeenCalled();

    download.resolve();
    await expect(firstResult).resolves.toBe(true);
    await expect(coordinator.run(blockedOperation)).resolves.toBe(true);
    expect(blockedOperation).toHaveBeenCalledOnce();
  });

  it("releases the lock only after a failed operation has rejected", async () => {
    const coordinator = createPdfExportOperationCoordinator();
    const download = createDeferred();
    const failedResult = coordinator.run(async () => {
      await download.promise;
    });
    const nextOperation = vi.fn(async () => {});

    await expect(coordinator.run(nextOperation)).resolves.toBe(false);
    download.reject(new Error("download failed"));
    await expect(failedResult).rejects.toThrow("download failed");
    await expect(coordinator.run(nextOperation)).resolves.toBe(true);
    expect(nextOperation).toHaveBeenCalledOnce();
  });
});
