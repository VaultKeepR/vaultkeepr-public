import { describe, it, expect } from "vitest";
import {
  maskEmail,
  maskUsername,
  maskWalletAddress,
  maskNotes,
  maskGeneric,
  DEMO_EMAIL,
  DEMO_USERNAME,
  DEMO_WALLET,
  DEMO_NOTES } from
"../../popup-src/src/lib/demo.js";


describe("maskEmail", () => {
  it("returns demo email for any input", () => {
    expect(maskEmail("real@example.com")).toBe(DEMO_EMAIL);
  });

  it("returns empty string for empty/undefined", () => {
    expect(maskEmail("")).toBe("");
    expect(maskEmail(undefined)).toBe("");
  });
});


describe("maskUsername", () => {
  it("returns demo username for any input", () => {
    expect(maskUsername("realuser")).toBe(DEMO_USERNAME);
  });

  it("returns empty string for empty/undefined", () => {
    expect(maskUsername("")).toBe("");
    expect(maskUsername(undefined)).toBe("");
  });
});


describe("maskWalletAddress", () => {
  it("returns demo wallet for any input", () => {
    expect(maskWalletAddress("0xabcdef1234567890")).toBe(DEMO_WALLET);
  });

  it("returns empty string for empty/undefined", () => {
    expect(maskWalletAddress("")).toBe("");
    expect(maskWalletAddress(undefined)).toBe("");
  });
});


describe("maskNotes", () => {
  it("returns demo notes for any input", () => {
    expect(maskNotes("secret note")).toBe(DEMO_NOTES);
  });

  it("returns empty string for empty/undefined", () => {
    expect(maskNotes("")).toBe("");
    expect(maskNotes(undefined)).toBe("");
  });
});


describe("maskGeneric", () => {
  it("returns placeholder for any input", () => {
    expect(maskGeneric("anything", "[hidden]")).toBe("[hidden]");
  });

  it("returns empty string for empty/undefined", () => {
    expect(maskGeneric("", "[hidden]")).toBe("");
    expect(maskGeneric(undefined, "[hidden]")).toBe("");
  });
});