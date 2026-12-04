import { describe, it, expect, vi } from "vitest";

vi.mock("@vaultkeepr/core", () => ({
  getEntryGroupLabel: (entry: any) => entry?.folder || "identifiants",
  getCardBrand: (pw: string) => {
    if (pw.startsWith("4")) return "visa";
    if (pw.startsWith("5")) return "mastercard";
    return null;
  },
  getLast4: (pw: string) => pw.slice(-4),
  CARD_BRAND_LABELS: { visa: "Visa", mastercard: "Mastercard" }
}));

import { getDisplaySiteName } from "./entryLabel";

describe("getDisplaySiteName", () => {
  it("extracts domain name from full URL", () => {
    expect(getDisplaySiteName("https://github.com/login")).toBe("Github");
  });

  it("strips www prefix", () => {
    expect(getDisplaySiteName("https://www.google.com")).toBe("Google");
  });

  it("handles URL without protocol", () => {
    expect(getDisplaySiteName("example.com")).toBe("Example");
  });

  it("handles IP addresses", () => {
    expect(getDisplaySiteName("https://192.168.1.1")).toBe("192.168.1.1");
  });

  it("handles local domains", () => {
    expect(getDisplaySiteName("nas.home")).toBe("nas.home");
    expect(getDisplaySiteName("freebox.local")).toBe("freebox.local");
  });

  it("returns empty string for empty input", () => {
    expect(getDisplaySiteName("")).toBe("");
    expect(getDisplaySiteName("   ")).toBe("");
  });

  it("returns empty string for null/undefined", () => {
    expect(getDisplaySiteName(null as any)).toBe("");
    expect(getDisplaySiteName(undefined as any)).toBe("");
  });

  it("capitalizes first letter of domain", () => {
    expect(getDisplaySiteName("amazon.fr")).toBe("Amazon");
  });

  it("truncates long invalid URLs that fail URL parsing", () => {

    const long = "://invalid url " + "x".repeat(40);
    const result = getDisplaySiteName(long);
    expect(result).toContain("…");
    expect(result.length).toBeLessThanOrEqual(32);
  });

  it("handles subdomains correctly", () => {
    expect(getDisplaySiteName("https://mail.google.com")).toBe("Google");
  });
});