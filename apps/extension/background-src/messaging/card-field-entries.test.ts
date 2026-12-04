import { describe, it, expect } from "vitest";
import { buildCardFieldEntries, splitExpiry } from "./card-field-entries.js";

function entryFor(entries: ReturnType<typeof buildCardFieldEntries>, fieldType: string) {
  return entries.find((e) => e.fieldType === fieldType);
}

describe("buildCardFieldEntries", () => {
  it("maps the payload actually sent by the card overlay", () => {
    const entries = buildCardFieldEntries({
      fullNumber: "4111111111111111",
      expiry: "12/28",
      cvv: "123",
      cardholderName: "TEST HOLDER",
      brand: "visa"
    });

    expect(entryFor(entries, "cc-number")?.value).toBe("4111111111111111");
    expect(entryFor(entries, "cc-name")?.value).toBe("TEST HOLDER");
    expect(entryFor(entries, "cc-exp")?.value).toBe("12/28");
    expect(entryFor(entries, "cc-exp-month")?.value).toBe("12");
    expect(entryFor(entries, "cc-exp-year")?.value).toBe("28");
    expect(entryFor(entries, "cc-csc")?.value).toBe("123");
    expect(entryFor(entries, "cc-type")?.value).toBe("visa");
  });

  it("splits a 4-digit expiry year", () => {
    const entries = buildCardFieldEntries({ fullNumber: "1", expiry: "01/2031" });
    expect(entryFor(entries, "cc-exp-month")?.value).toBe("01");
    expect(entryFor(entries, "cc-exp-year")?.value).toBe("2031");
  });

  it("keeps the legacy payload keys working", () => {
    const entries = buildCardFieldEntries({
      number: "5555555555554444",
      holder: "LEGACY HOLDER",
      expiry: "05/30",
      expiryMonth: "05",
      expiryYear: "2030",
      cvv: "999",
      brand: "mastercard"
    });

    expect(entryFor(entries, "cc-number")?.value).toBe("5555555555554444");
    expect(entryFor(entries, "cc-name")?.value).toBe("LEGACY HOLDER");
    expect(entryFor(entries, "cc-exp-month")?.value).toBe("05");
    expect(entryFor(entries, "cc-exp-year")?.value).toBe("2030");
  });

  it("prefers explicit month/year over the split expiry", () => {
    const entries = buildCardFieldEntries({
      expiry: "12/28",
      expiryMonth: "07",
      expiryYear: "2033"
    });
    expect(entryFor(entries, "cc-exp-month")?.value).toBe("07");
    expect(entryFor(entries, "cc-exp-year")?.value).toBe("2033");
  });

  it("ignores empty values and a missing card", () => {
    expect(buildCardFieldEntries(null as unknown as Record<string, unknown>)).toEqual([]);
    expect(buildCardFieldEntries({ fullNumber: "", expiry: "", cvv: "  " })).toEqual([]);
  });
});

describe("splitExpiry", () => {
  it("splits MM/AA and MM/YYYY", () => {
    expect(splitExpiry("09/29")).toEqual({ month: "09", year: "29" });
    expect(splitExpiry(" 09 / 2029 ")).toEqual({ month: "09", year: "2029" });
  });

  it("returns empty parts for a malformed expiry", () => {
    expect(splitExpiry("nope")).toEqual({ month: "nope", year: "" });
    expect(splitExpiry(undefined as unknown as string)).toEqual({ month: "", year: "" });
  });
});
