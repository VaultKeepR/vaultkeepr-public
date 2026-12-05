import { describe, it, expect } from "vitest";
import {
  formatExpiryMMAA,
  formatBirthDateJJMMAAAA,
  formatTotp } from
"../../popup-src/src/lib/format.js";


describe("formatExpiryMMAA", () => {
  it("formats partial input (2 digits)", () => {
    expect(formatExpiryMMAA("12")).toBe("12");
  });

  it("formats full expiry", () => {
    expect(formatExpiryMMAA("1234")).toBe("12/34");
  });

  it("strips non-digits", () => {
    expect(formatExpiryMMAA("12/34")).toBe("12/34");
  });

  it("truncates to 4 digits", () => {
    expect(formatExpiryMMAA("123456")).toBe("12/34");
  });

  it("handles empty input", () => {
    expect(formatExpiryMMAA("")).toBe("");
  });

  it("handles null/undefined", () => {
    expect(formatExpiryMMAA(null as any)).toBe("");
    expect(formatExpiryMMAA(undefined as any)).toBe("");
  });
});


describe("formatBirthDateJJMMAAAA", () => {
  it("formats partial input (2 digits)", () => {
    expect(formatBirthDateJJMMAAAA("15")).toBe("15");
  });

  it("formats day+month", () => {
    expect(formatBirthDateJJMMAAAA("1506")).toBe("15/06");
  });

  it("formats full date", () => {
    expect(formatBirthDateJJMMAAAA("15061990")).toBe("15/06/1990");
  });

  it("strips non-digits", () => {
    expect(formatBirthDateJJMMAAAA("15/06/1990")).toBe("15/06/1990");
  });

  it("truncates to 8 digits", () => {
    expect(formatBirthDateJJMMAAAA("150619901234")).toBe("15/06/1990");
  });

  it("handles empty input", () => {
    expect(formatBirthDateJJMMAAAA("")).toBe("");
  });
});


describe("formatTotp", () => {
  it("inserts a space after the third digit of a 6-digit code", () => {
    expect(formatTotp("612188")).toBe("612 188");
  });

  it("formats 000000 as '000 000'", () => {
    expect(formatTotp("000000")).toBe("000 000");
  });

  it("formats 999999 as '999 999'", () => {
    expect(formatTotp("999999")).toBe("999 999");
  });

  it("returns the placeholder '—' unchanged", () => {
    expect(formatTotp("—")).toBe("—");
  });

  it("returns empty string unchanged", () => {
    expect(formatTotp("")).toBe("");
  });

  it("returns a 5-digit code unchanged (not 6 digits yet)", () => {
    expect(formatTotp("12345")).toBe("12345");
  });

  it("returns a 7-digit code unchanged (unexpected length)", () => {
    expect(formatTotp("1234567")).toBe("1234567");
  });

  it("returns a non-numeric code unchanged", () => {
    expect(formatTotp("abc123")).toBe("abc123");
  });
});