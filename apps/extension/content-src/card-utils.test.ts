import { describe, it, expect } from "vitest";
import {
  detectCardBrand,
  luhnCheck,
  getCardBrandName,
  formatCardNumber } from
"./card-utils";

describe("detectCardBrand", () => {
  it("detects Visa", () => {
    expect(detectCardBrand("4111111111111111")).toBe("visa");
  });

  it("detects Mastercard", () => {
    expect(detectCardBrand("5555555555554444")).toBe("mastercard");
  });

  it("detects Amex", () => {
    expect(detectCardBrand("378282246310005")).toBe("amex");
  });

  it("detects Discover", () => {
    expect(detectCardBrand("6011111111111117")).toBe("discover");
  });

  it("returns unknown for short input", () => {
    expect(detectCardBrand("123")).toBe("unknown");
  });

  it("handles formatted input with spaces", () => {
    expect(detectCardBrand("4111 1111 1111 1111")).toBe("visa");
  });
});

describe("luhnCheck", () => {
  it("passes a valid Visa number", () => {
    expect(luhnCheck("4111111111111111")).toBe(true);
  });

  it("passes a valid Mastercard number", () => {
    expect(luhnCheck("5555555555554444")).toBe(true);
  });

  it("passes a valid Amex number", () => {
    expect(luhnCheck("378282246310005")).toBe(true);
  });

  it("rejects an invalid number", () => {
    expect(luhnCheck("4111111111111112")).toBe(false);
  });

  it("rejects a number that is too short", () => {
    expect(luhnCheck("4111")).toBe(false);
  });
});

describe("getCardBrandName", () => {
  it("returns readable names", () => {
    expect(getCardBrandName("visa")).toBe("Visa");
    expect(getCardBrandName("mastercard")).toBe("Mastercard");
    expect(getCardBrandName("amex")).toBe("American Express");
  });
});

describe("formatCardNumber", () => {
  it("formats Visa with 4-4-4-4 grouping", () => {
    expect(formatCardNumber("4111111111111111")).toBe("4111 1111 1111 1111");
  });

  it("formats Amex with 4-6-5 grouping", () => {
    expect(formatCardNumber("378282246310005")).toBe("3782 822463 10005");
  });

  it("handles already-formatted input", () => {
    expect(formatCardNumber("4111 1111 1111 1111")).toBe("4111 1111 1111 1111");
  });
});