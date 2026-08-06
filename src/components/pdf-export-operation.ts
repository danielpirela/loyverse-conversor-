import {
  beginTrackedOperation,
  createInFlightOperationTracker,
  finishTrackedOperation,
} from "./in-flight-operation-tracker";

const PDF_EXPORT_OPERATION_ID = "pdf-export";

export interface PdfExportOperationCoordinator {
  run(operation: () => Promise<void>): Promise<boolean>;
}

export function createPdfExportOperationCoordinator(): PdfExportOperationCoordinator {
  const tracker = createInFlightOperationTracker();

  return {
    async run(operation): Promise<boolean> {
      if (!beginTrackedOperation(tracker, PDF_EXPORT_OPERATION_ID)) {
        return false;
      }

      try {
        await operation();
        return true;
      } finally {
        finishTrackedOperation(tracker, PDF_EXPORT_OPERATION_ID);
      }
    },
  };
}
