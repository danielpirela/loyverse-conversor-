import { describe, expect, it } from "vitest";

import type { CategoryMarkupPreviewPdfSource } from "../domain/pricing/category-markup-preview-pdf";
import {
  beginCategoryMarkupPreviewPdfOperation,
  completeCategoryMarkupPreviewPdfOperation,
  createCategoryMarkupPreviewPdfOperationState,
  resetCategoryMarkupPreviewPdfOperation,
  shouldRestoreCategoryMarkupPreviewPdfFocus,
} from "./category-markup-preview-pdf-operation";

function previewSource(): CategoryMarkupPreviewPdfSource {
  return {
    rows: [
      {
        id: "item-1",
        productName: "Galletas",
        variantName: "Paquete familiar",
        currentPrice: "2.40",
        newPrice: "3.17",
        direction: "higher",
      },
    ],
    eligibleCount: 1,
    skippedLockedCount: 2,
    skippedWithoutCostCount: 3,
    validationMessage: null,
  };
}

function beginInput(preview = previewSource()) {
  return {
    preview,
    validationMessage: null,
    category: "Chucherías",
    marginPercent: 37.5,
    generatedAt: new Date(2026, 7, 3, 14, 5),
    isApplying: false,
  };
}

describe("category markup preview PDF operation", () => {
  it("captures exact preview values and synchronously rejects a repeated start", () => {
    const preview = previewSource();
    const first = beginCategoryMarkupPreviewPdfOperation(
      createCategoryMarkupPreviewPdfOperationState(),
      beginInput(preview),
    );
    if (!first.started) throw new Error("Expected the first export to start.");

    preview.rows[0].newPrice = "999.99";
    expect(first.snapshot).toMatchObject({
      category: "Chucherías",
      marginPercent: 37.5,
      affectedCount: 1,
      protectedCount: 2,
      missingCostCount: 3,
      rows: [{ currentPrice: "2.40", newPrice: "3.17", direction: "higher" }],
    });

    const repeated = beginCategoryMarkupPreviewPdfOperation(first.state, beginInput(preview));
    expect(repeated).toMatchObject({
      started: false,
      state: { phase: "exporting", activeOperationId: first.operationId },
    });
  });

  it("recovers from failure, permits retry, and ignores stale completions", () => {
    const first = beginCategoryMarkupPreviewPdfOperation(
      createCategoryMarkupPreviewPdfOperationState(),
      beginInput(),
    );
    if (!first.started) throw new Error("Expected the first export to start.");

    const failed = completeCategoryMarkupPreviewPdfOperation(
      first.state,
      first.operationId,
      "error",
    );
    expect(failed).toMatchObject({
      accepted: true,
      state: { phase: "error", activeOperationId: null },
    });
    expect(
      shouldRestoreCategoryMarkupPreviewPdfFocus(failed.state, {
        open: true,
        isPreviewStep: true,
        isExportAvailable: true,
        restorationRequested: true,
      }),
    ).toBe(true);
    expect(
      shouldRestoreCategoryMarkupPreviewPdfFocus(failed.state, {
        open: false,
        isPreviewStep: true,
        isExportAvailable: true,
        restorationRequested: true,
      }),
    ).toBe(false);

    const retry = beginCategoryMarkupPreviewPdfOperation(failed.state, beginInput());
    if (!retry.started) throw new Error("Expected retry after failure to start.");
    expect(retry.operationId).toBe(first.operationId + 1);

    const stale = completeCategoryMarkupPreviewPdfOperation(
      retry.state,
      first.operationId,
      "success",
    );
    expect(stale).toEqual({ accepted: false, state: retry.state });

    const succeeded = completeCategoryMarkupPreviewPdfOperation(
      retry.state,
      retry.operationId,
      "success",
    );
    expect(succeeded).toMatchObject({
      accepted: true,
      state: { phase: "success", activeOperationId: null },
    });
  });

  it("preserves monotonic identity across reset and rejects the stale pre-reset completion", () => {
    const first = beginCategoryMarkupPreviewPdfOperation(
      createCategoryMarkupPreviewPdfOperationState(),
      beginInput(),
    );
    if (!first.started) throw new Error("Expected the first export to start.");

    const resetState = resetCategoryMarkupPreviewPdfOperation(first.state);
    const second = beginCategoryMarkupPreviewPdfOperation(resetState, beginInput());
    if (!second.started) throw new Error("Expected the post-reset export to start.");
    expect(second.operationId).toBeGreaterThan(first.operationId);

    const staleCompletion = completeCategoryMarkupPreviewPdfOperation(
      second.state,
      first.operationId,
      "success",
    );
    expect(staleCompletion).toEqual({ accepted: false, state: second.state });
    expect(staleCompletion.state).toMatchObject({
      phase: "exporting",
      activeOperationId: second.operationId,
    });
  });

  it("does not restore focus when the completed export is no longer available", () => {
    const completedState = {
      ...createCategoryMarkupPreviewPdfOperationState(),
      phase: "success" as const,
    };

    expect(
      shouldRestoreCategoryMarkupPreviewPdfFocus(completedState, {
        open: true,
        isPreviewStep: true,
        isExportAvailable: false,
        restorationRequested: true,
      }),
    ).toBe(false);
  });
});
