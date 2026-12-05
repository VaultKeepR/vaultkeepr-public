import { describe, it, expect } from "vitest";
import {
  digitsOnly,
  getCardBrand,
  getLast4,
  maskCardNumber,
  formatCardDisplayMasked,
  CARD_BRAND_LABELS } from
"./cards";

describe("digitsOnly", () => {
  it("removes non-digit characters", () => {
    expect(digitsOnly("4111-1111-1111-1111")).toBe("4111111111111111");
  });

  it("returns empty string for no digits", () => {
    expect(digitsOnly("abcd")).toBe("");
  });

  it("handles empty string", () => {
    expect(digitsOnly("")).toBe("");
  });

  it("keeps digits intact", () => {
    expect(digitsOnly("123456")).toBe("123456");
  });
});

describe("getCardBrand", () => {
  it("detects Visa (starts with 4)", () => {
    expect(getCardBrand("4111111111111111")).toBe("visa");
    expect(getCardBrand("4000000000000002")).toBe("visa");
  });

  it("detects Amex (34 or 37)", () => {
    expect(getCardBrand("378282246310005")).toBe("amex");
    expect(getCardBrand("340000000000000")).toBe("amex");
  });

  it("detects Mastercard (51-55)", () => {
    expect(getCardBrand("5100000000000000")).toBe("mastercard");
    expect(getCardBrand("5500000000000000")).toBe("mastercard");
  });

  it("detects Mastercard (2221-2720)", () => {
    expect(getCardBrand("2221000000000000")).toBe("mastercard");
    expect(getCardBrand("2720000000000000")).toBe("mastercard");
    expect(getCardBrand("2721000000000000")).toBeNull();
  });

  it("detects Discover (6011, 65, 644-649)", () => {
    expect(getCardBrand("6011000000000000")).toBe("discover");
    expect(getCardBrand("6500000000000000")).toBe("discover");
    expect(getCardBrand("6440000000000000")).toBe("discover");
    expect(getCardBrand("6490000000000000")).toBe("discover");
  });

  it("returns null for unknown or too short", () => {
    expect(getCardBrand("1")).toBeNull();
    expect(getCardBrand("9999999999999999")).toBeNull();
    expect(getCardBrand("")).toBeNull();
  });

  it("ignores spaces and dashes", () => {
    expect(getCardBrand("4111 1111 1111 1111")).toBe("visa");
    expect(getCardBrand("5100-0000-0000-0000")).toBe("mastercard");
  });
});

describe("getLast4", () => {
  it("returns last 4 digits", () => {
    expect(getLast4("4111111111111111")).toBe("1111");
  });

  it("strips non-digits before slicing", () => {
    expect(getLast4("4111-1111-1111-1234")).toBe("1234");
  });

  it("returns fewer than 4 if short", () => {
    expect(getLast4("12")).toBe("12");
  });
});

describe("maskCardNumber", () => {
  it("masks full 16-digit card", () => {
    expect(maskCardNumber("4111111111111111")).toBe("•••• •••• •••• 1111");
  });

  it("masks short input", () => {
    expect(maskCardNumber("1234")).toBe("•••• 1234");
  });

  it("handles empty input", () => {
    expect(maskCardNumber("")).toBe("••••");
  });
});

describe("formatCardDisplayMasked", () => {
  it("formats Amex (4-6-5 grouping)", () => {
    const result = formatCardDisplayMasked("378282246310005", "amex");
    expect(result).toContain("••••");
    expect(result).toContain("0005");
  });

  it("formats standard card (4-4-4-4 grouping)", () => {
    const result = formatCardDisplayMasked("4111111111111111", "visa");
    expect(result).toBe("•••• •••• •••• 1111");
  });

  it("returns empty for empty input", () => {
    expect(formatCardDisplayMasked("")).toBe("");
  });

  it("returns raw digits for 1-4 chars", () => {
    expect(formatCardDisplayMasked("1234")).toBe("1234");
  });

  it("partially masks 5-8 chars", () => {
    expect(formatCardDisplayMasked("12345678")).toBe("•••• 5678");
  });

  it("partially masks 9-12 chars", () => {
    expect(formatCardDisplayMasked("123456789012")).toBe("•••• •••• 9012");
  });
});

describe("CARD_BRAND_LABELS", () => {
  it("has labels for all 4 brands", () => {
    expect(CARD_BRAND_LABELS.visa).toBe("Visa");
    expect(CARD_BRAND_LABELS.mastercard).toBe("Mastercard");
    expect(CARD_BRAND_LABELS.amex).toBe("American Express");
    expect(CARD_BRAND_LABELS.discover).toBe("Discover");
  });
});