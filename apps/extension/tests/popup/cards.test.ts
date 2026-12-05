import { describe, it, expect } from "vitest";
import {
  digitsOnly,
  getCardBrand,
  getLast4,
  maskCardNumber,
  formatCardDisplayMasked,
  CARD_BRAND_LABELS } from
"../../popup-src/src/lib/cards.js";


describe("digitsOnly", () => {
  it("removes non-digit characters", () => {
    expect(digitsOnly("4111-1111-1111-1111")).toBe("4111111111111111");
  });

  it("keeps only digits", () => {
    expect(digitsOnly("abc123def456")).toBe("123456");
  });

  it("returns empty string for no digits", () => {
    expect(digitsOnly("abcdef")).toBe("");
  });

  it("handles empty input", () => {
    expect(digitsOnly("")).toBe("");
  });
});


describe("getCardBrand", () => {
  it("detects Visa (starts with 4)", () => {
    expect(getCardBrand("4111111111111111")).toBe("visa");
  });

  it("detects Amex (starts with 34)", () => {
    expect(getCardBrand("341111111111111")).toBe("amex");
  });

  it("detects Amex (starts with 37)", () => {
    expect(getCardBrand("371111111111111")).toBe("amex");
  });

  it("detects Mastercard (starts with 51-55)", () => {
    expect(getCardBrand("5111111111111111")).toBe("mastercard");
    expect(getCardBrand("5511111111111111")).toBe("mastercard");
  });

  it("detects Mastercard (2221-2720 range)", () => {
    expect(getCardBrand("2221000000000000")).toBe("mastercard");
    expect(getCardBrand("2720000000000000")).toBe("mastercard");
  });

  it("detects Discover (6011)", () => {
    expect(getCardBrand("6011111111111111")).toBe("discover");
  });

  it("detects Discover (65)", () => {
    expect(getCardBrand("6511111111111111")).toBe("discover");
  });

  it("detects Discover (644-649)", () => {
    expect(getCardBrand("6441111111111111")).toBe("discover");
    expect(getCardBrand("6491111111111111")).toBe("discover");
  });

  it("returns null for unknown brand", () => {
    expect(getCardBrand("9999999999999999")).toBeNull();
  });

  it("returns null for too short input", () => {
    expect(getCardBrand("4")).toBeNull();
    expect(getCardBrand("")).toBeNull();
  });
});


describe("getLast4", () => {
  it("returns last 4 digits", () => {
    expect(getLast4("4111111111111111")).toBe("1111");
  });

  it("handles short numbers", () => {
    expect(getLast4("123")).toBe("123");
  });

  it("strips non-digits", () => {
    expect(getLast4("4111-1111-1111-1234")).toBe("1234");
  });
});


describe("maskCardNumber", () => {
  it("masks all but last 4", () => {
    expect(maskCardNumber("4111111111111111")).toBe("•••• •••• •••• 1111");
  });

  it("handles short numbers", () => {
    expect(maskCardNumber("1234")).toBe("•••• 1234");
  });

  it("handles very short input", () => {
    expect(maskCardNumber("12")).toBe("•••• 12");
  });
});


describe("formatCardDisplayMasked", () => {
  it("formats standard card", () => {
    const result = formatCardDisplayMasked("4111111111111111", "visa");
    expect(result).toContain("1111");
  });

  it("formats Amex with different grouping", () => {
    const result = formatCardDisplayMasked("341111111111111", "amex");
    expect(result).toContain("1111");
  });

  it("returns empty for empty input", () => {
    expect(formatCardDisplayMasked("")).toBe("");
  });
});


describe("CARD_BRAND_LABELS", () => {
  it("has labels for all brands", () => {
    expect(CARD_BRAND_LABELS.visa).toBe("Visa");
    expect(CARD_BRAND_LABELS.mastercard).toBe("Mastercard");
    expect(CARD_BRAND_LABELS.amex).toBe("American Express");
    expect(CARD_BRAND_LABELS.discover).toBe("Discover");
  });
});