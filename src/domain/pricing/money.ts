import Decimal from "decimal.js";

Decimal.set({
  precision: 32,
  rounding: Decimal.ROUND_HALF_UP,
  toExpNeg: -18,
  toExpPos: 30,
});

const DECIMAL_INPUT_PATTERN = /^(?:0|[1-9]\d*)(?:\.\d+)?$/;
const MAX_USD = new Decimal("999999999999.99");
const MAX_RATE = new Decimal("999999999999.999999");
const MAX_VES = new Decimal("9999999999999999.99");

export const USD_DECIMAL_PLACES = 2;
export const VES_DECIMAL_PLACES = 2;
export const RATE_DECIMAL_PLACES = 6;

export type PricingValidationCode =
  | "required"
  | "invalid_format"
  | "negative"
  | "too_many_decimals"
  | "out_of_range"
  | "must_be_positive";

export class PricingValidationError extends Error {
  readonly code: PricingValidationCode;

  constructor(code: PricingValidationCode, message: string) {
    super(message);
    this.name = "PricingValidationError";
    this.code = code;
  }
}

export interface ParsedAmount {
  decimal: Decimal;
  value: string;
}

function normalizeDecimalInput(value: string): string {
  const compact = String(value).trim().replaceAll(" ", "");

  if (compact.length === 0) {
    throw new PricingValidationError("required", "Ingrese un valor.");
  }

  if (compact.startsWith("-")) {
    throw new PricingValidationError("negative", "Los importes no pueden ser negativos.");
  }

  const normalized =
    compact.includes(",") && !compact.includes(".") ? compact.replace(",", ".") : compact;

  if (!DECIMAL_INPUT_PATTERN.test(normalized)) {
    throw new PricingValidationError(
      "invalid_format",
      "Use un número decimal sin separadores de miles.",
    );
  }

  return normalized;
}

function parseAmount(
  rawValue: string,
  decimalPlaces: number,
  maximum: Decimal,
  requirePositive: boolean,
): ParsedAmount {
  const normalized = normalizeDecimalInput(rawValue);
  const decimal = new Decimal(normalized);

  if (requirePositive && decimal.lte(0)) {
    throw new PricingValidationError("must_be_positive", "La tasa debe ser mayor que cero.");
  }

  if (decimal.decimalPlaces() > decimalPlaces) {
    throw new PricingValidationError(
      "too_many_decimals",
      `Use como máximo ${decimalPlaces} decimales.`,
    );
  }

  if (decimal.gt(maximum)) {
    throw new PricingValidationError("out_of_range", "El importe supera el límite permitido.");
  }

  return {
    decimal,
    value: decimal.toFixed(decimalPlaces),
  };
}

export function parseUsdAmount(value: string): ParsedAmount {
  return parseAmount(value, USD_DECIMAL_PLACES, MAX_USD, false);
}

export function parseExchangeRate(value: string): ParsedAmount {
  return parseAmount(value, RATE_DECIMAL_PLACES, MAX_RATE, true);
}

export function parseVesAmount(value: string): ParsedAmount {
  return parseAmount(value, VES_DECIMAL_PLACES, MAX_VES, false);
}

export function parseOptionalUsdAmount(value: unknown): ParsedAmount | null {
  if (value === null) {
    return null;
  }

  if (typeof value !== "string" && typeof value !== "number") {
    throw new PricingValidationError("invalid_format", "Use un número decimal válido.");
  }

  if (typeof value === "number" && !Number.isFinite(value)) {
    throw new PricingValidationError("invalid_format", "Use un número decimal válido.");
  }

  const normalizedValue = String(value);
  if (normalizedValue.trim().length === 0) {
    return null;
  }

  return parseUsdAmount(normalizedValue);
}

export function hasUsableUsdAmount(value: unknown): boolean {
  try {
    return parseOptionalUsdAmount(value) !== null;
  } catch {
    return false;
  }
}

export function calculateVesAmount(usdValue: string, exchangeRate: string): ParsedAmount {
  const usd = parseUsdAmount(usdValue);
  const rate = parseExchangeRate(exchangeRate);
  const converted = usd.decimal
    .mul(rate.decimal)
    .toDecimalPlaces(VES_DECIMAL_PLACES, Decimal.ROUND_HALF_UP);

  if (converted.gt(MAX_VES)) {
    throw new PricingValidationError(
      "out_of_range",
      "El importe convertido supera el límite permitido.",
    );
  }

  return {
    decimal: converted,
    value: converted.toFixed(VES_DECIMAL_PLACES),
  };
}

export function tryCalculateVesAmount(
  usdValue: string | null,
  exchangeRate: string | null,
): ParsedAmount | null {
  if (usdValue === null || exchangeRate === null) {
    return null;
  }

  try {
    return calculateVesAmount(usdValue, exchangeRate);
  } catch (error) {
    if (error instanceof PricingValidationError) {
      return null;
    }

    throw error;
  }
}

export function formatDecimalForInput(value: string): string {
  return String(value)
    .replace(/(\.\d*?)0+$/, "$1")
    .replace(/\.$/, "");
}

export function isValidMarginPercent(value: number): boolean {
  return Number.isFinite(value) && value >= 0 && value < 100;
}

export function calculateMarkupPrice(usdCost: string, marginPercent: number): string {
  const parsed = parseUsdAmount(usdCost);

  if (!isValidMarginPercent(marginPercent)) {
    throw new PricingValidationError(
      "out_of_range",
      "El margen debe ser mayor o igual a 0 y menor a 100%.",
    );
  }

  const margin = new Decimal(marginPercent).div(100);

  const price = parsed.decimal
    .div(new Decimal(1).minus(margin))
    .toDecimalPlaces(USD_DECIMAL_PLACES, Decimal.ROUND_HALF_UP);

  return price.toFixed(USD_DECIMAL_PLACES);
}

export function calculateMarginPercent(usdCost: string, usdPrice: string): number | null {
  try {
    const cost = parseUsdAmount(usdCost);
    const price = parseUsdAmount(usdPrice);

    if (price.decimal.lte(0) || cost.decimal.gte(price.decimal)) {
      return null;
    }

    const margin = new Decimal(1)
      .minus(cost.decimal.div(price.decimal))
      .mul(100)
      .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

    return margin.toNumber();
  } catch {
    return null;
  }
}
