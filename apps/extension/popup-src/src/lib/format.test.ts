import { describe, it, expect } from "vitest";
import { formatExpiryMMAA, formatBirthDateJJMMAAAA } from "./format";

describe("formatExpiryMMAA", () => {
  it("formats full expiry", () => {
    expect(formatExpiryMMAA("1225")).toBe("12/25");
  });

  it("formats partial month", () => {
    expect(formatExpiryMMAA("1")).toBe("1");
    expect(formatExpiryMMAA("12")).toBe("12");
  });

  it("formats partial year", () => {
    expect(formatExpiryMMAA("122")).toBe("12/2");
  });

  it("strips non-digits", () => {
    expect(formatExpiryMMAA("12/25")).toBe("12/25");
    expect(formatExpiryMMAA("12-25")).toBe("12/25");
  });

  it("truncates to 4 digits", () => {
    expect(formatExpiryMMAA("12251234")).toBe("12/25");
  });

  it("handles empty string", () => {
    expect(formatExpiryMMAA("")).toBe("");
  });

  it("handles null/undefined", () => {
    expect(formatExpiryMMAA(null as any)).toBe("");
    expect(formatExpiryMMAA(undefined as any)).toBe("");
  });
});

describe("formatBirthDateJJMMAAAA", () => {
  it("formats full date", () => {
    expect(formatBirthDateJJMMAAAA("15061990")).toBe("15/06/1990");
  });

  it("formats partial day", () => {
    expect(formatBirthDateJJMMAAAA("1")).toBe("1");
    expect(formatBirthDateJJMMAAAA("15")).toBe("15");
  });

  it("formats partial month", () => {
    expect(formatBirthDateJJMMAAAA("150")).toBe("15/0");
    expect(formatBirthDateJJMMAAAA("1506")).toBe("15/06");
  });

  it("formats partial year", () => {
    expect(formatBirthDateJJMMAAAA("1506199")).toBe("15/06/199");
  });

  it("strips non-digits", () => {
    expect(formatBirthDateJJMMAAAA("15/06/1990")).toBe("15/06/1990");
  });

  it("truncates to 8 digits", () => {
    expect(formatBirthDateJJMMAAAA("150619901234")).toBe("15/06/1990");
  });

  it("handles empty string", () => {
    expect(formatBirthDateJJMMAAAA("")).toBe("");
  });
});