import { PricingValidationError } from "../domain/pricing/money";
import type { ActionError, ActionErrorCode } from "../shared/contracts";

export class ServerError extends Error {
  readonly code: ActionErrorCode;
  readonly retryable: boolean;

  constructor(code: ActionErrorCode, message: string, retryable = false) {
    super(message);
    this.name = "ServerError";
    this.code = code;
    this.retryable = retryable;
  }
}

export function toActionError(error: unknown): ActionError {
  if (error instanceof ServerError) {
    return {
      code: error.code,
      message: error.message,
      retryable: error.retryable,
    };
  }

  if (error instanceof PricingValidationError) {
    return {
      code: "validation_error",
      message: error.message,
      retryable: false,
    };
  }

  return {
    code: "unknown_error",
    message: "No se pudo completar la operación. Inténtelo de nuevo.",
    retryable: true,
  };
}
