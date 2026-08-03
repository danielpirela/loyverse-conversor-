import Decimal from "decimal.js";
import { z } from "zod";

const DECIMAL_PATTERN = /^(?:0|[1-9]\d*)(?:\.\d+)?$/;

function coerceString(value: unknown): string {
  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value) : "";
  }

  if (typeof value === "string") {
    return value;
  }

  return "";
}

function normalizeComma(value: string): string {
  return value.includes(",") && !value.includes(".") ? value.replace(",", ".") : value;
}

function decimalPlaces(value: string): number {
  const normalized = normalizeComma(value);
  const dotIndex = normalized.indexOf(".");
  return dotIndex === -1 ? 0 : normalized.length - dotIndex - 1;
}

const baseDecimalString = z.preprocess(coerceString, z.string());

export const exchangeRateSchema = baseDecimalString
  .transform((v) => v.trim())
  .pipe(
    z
      .string()
      .min(1, "Ingrese la tasa BCV")
      .refine(
        (v) => DECIMAL_PATTERN.test(normalizeComma(v)),
        "Use un número decimal sin separadores de miles",
      )
      .refine((v) => !v.startsWith("-"), "La tasa no puede ser negativa")
      .refine((v) => decimalPlaces(v) <= 6, "Use máximo 6 decimales")
      .refine(
        (v) => {
          try {
            const d = new Decimal(normalizeComma(v));
            return d.gt(0) && d.lte(new Decimal("999999999999.999999"));
          } catch {
            return false;
          }
        },
        "La tasa supera el límite permitido",
      ),
  );

export const usdAmountSchema = baseDecimalString
  .transform((v) => v.trim())
  .pipe(
    z
      .string()
      .refine(
        (v) => v.length === 0 || DECIMAL_PATTERN.test(normalizeComma(v)),
        "Use un número decimal sin separadores de miles",
      )
      .refine((v) => v.length === 0 || !v.startsWith("-"), "El importe no puede ser negativo")
      .refine((v) => v.length === 0 || decimalPlaces(v) <= 2, "Use máximo 2 decimales")
      .refine(
        (v) => {
          if (v.length === 0) {
            return true;
          }

          try {
            const d = new Decimal(normalizeComma(v));
            return d.gte(0) && d.lte(new Decimal("999999999999.99"));
          } catch {
            return false;
          }
        },
        "El importe supera el límite permitido",
      ),
  );

export type ExchangeRateValidation = z.infer<typeof exchangeRateSchema>;
export type UsdAmountValidation = z.infer<typeof usdAmountSchema>;

export function validateExchangeRate(value: string | number): string | null {
  const result = exchangeRateSchema.safeParse(value);

  if (result.success) {
    return null;
  }

  return result.error.issues[0].message;
}

export function validateUsdAmount(value: string | number): string | null {
  const result = usdAmountSchema.safeParse(value);

  if (result.success) {
    return null;
  }

  return result.error.issues[0].message;
}
