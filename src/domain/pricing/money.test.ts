import { describe, expect, it } from "vitest";

import {
  calculateMarkupPrice,
  calculateVesAmount,
  hasUsableUsdAmount,
  isValidMarginPercent,
  PricingValidationError,
  parseExchangeRate,
  parseOptionalUsdAmount,
  parseUsdAmount,
} from "./money";

describe("pricing money", () => {
  it("calculates VES using decimal multiplication and half-up rounding", () => {
    expect(calculateVesAmount("1.01", "36.255").value).toBe("36.62");
    expect(calculateVesAmount("0.01", "0.5").value).toBe("0.01");
  });

  it("normalizes comma decimal input without using binary floats", () => {
    expect(parseUsdAmount(" 12,50 ").value).toBe("12.50");
    expect(parseExchangeRate("36,25").value).toBe("36.250000");
  });

  it("rejects more precision than the documented source-of-truth policy", () => {
    expect(() => parseUsdAmount("10.999")).toThrow(PricingValidationError);
    expect(() => parseExchangeRate("36.1234567")).toThrow(PricingValidationError);
  });

  it("rejects negative amounts and a zero exchange rate", () => {
    expect(() => parseUsdAmount("-1.00")).toThrow(PricingValidationError);
    expect(() => parseExchangeRate("0")).toThrow(PricingValidationError);
  });

  it("calculates gross-margin prices with half-up USD rounding", () => {
    expect(calculateMarkupPrice("80.00", 20)).toBe("100.00");
    expect(calculateMarkupPrice("1.00", 33)).toBe("1.49");
    expect(calculateMarkupPrice("80.00", 50)).toBe("160.00");
  });

  it("enforces the margin range from zero inclusive to 100 exclusive", () => {
    expect(isValidMarginPercent(0)).toBe(true);
    expect(isValidMarginPercent(50)).toBe(true);
    expect(isValidMarginPercent(99.99)).toBe(true);
    expect(isValidMarginPercent(-0.01)).toBe(false);
    expect(isValidMarginPercent(100)).toBe(false);
    expect(isValidMarginPercent(Number.NaN)).toBe(false);
    expect(() => calculateMarkupPrice("10.00", -1)).toThrow(PricingValidationError);
    expect(() => calculateMarkupPrice("10.00", 100)).toThrow(PricingValidationError);
  });

  it("identifies absent and malformed USD costs without rejecting zero", () => {
    expect(hasUsableUsdAmount("0.00")).toBe(true);
    expect(hasUsableUsdAmount("80.00")).toBe(true);
    expect(hasUsableUsdAmount(80)).toBe(true);
    expect(parseOptionalUsdAmount(80)?.value).toBe("80.00");
    expect(hasUsableUsdAmount(null)).toBe(false);
    expect(hasUsableUsdAmount("")).toBe(false);
    expect(hasUsableUsdAmount("NaN")).toBe(false);
    expect(hasUsableUsdAmount(Number.NaN)).toBe(false);
    expect(hasUsableUsdAmount(Number.POSITIVE_INFINITY)).toBe(false);
    expect(hasUsableUsdAmount({ value: 80 })).toBe(false);
    expect(hasUsableUsdAmount(undefined)).toBe(false);
    expect(hasUsableUsdAmount(80.001)).toBe(false);
  });
});
