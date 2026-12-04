import { describe, it, expect, vi } from "vitest";

vi.mock("@vaultkeepr/core", () => ({
  generatePassphrase: () => "correct horse battery staple"
}));

import { generatePassword } from "./password";

describe("generatePassword", () => {
  it("generates password with default length 20", () => {
    const pw = generatePassword();
    expect(pw).toHaveLength(20);
  });

  it("generates password with custom length", () => {
    const pw = generatePassword({ length: 32 });
    expect(pw).toHaveLength(32);
  });

  it("generates password with length 8", () => {
    const pw = generatePassword({ length: 8 });
    expect(pw).toHaveLength(8);
  });

  it("includes uppercase when enabled", () => {
    const pw = generatePassword({ upper: true, lower: false, numbers: false, symbols: false, length: 50 });
    expect(pw).toMatch(/[A-Z]/);
  });

  it("includes lowercase when enabled", () => {
    const pw = generatePassword({ upper: false, lower: true, numbers: false, symbols: false, length: 50 });
    expect(pw).toMatch(/[a-z]/);
  });

  it("includes numbers when enabled", () => {
    const pw = generatePassword({ upper: false, lower: false, numbers: true, symbols: false, length: 50 });
    expect(pw).toMatch(/[0-9]/);
  });

  it("includes symbols when enabled", () => {
    const pw = generatePassword({ upper: false, lower: false, numbers: false, symbols: true, length: 50 });
    expect(pw).toMatch(/[!@#$%&*+=?-]/);
  });

  it("falls back to lowercase+numbers when all charsets disabled", () => {
    const pw = generatePassword({ upper: false, lower: false, numbers: false, symbols: false, length: 50 });
    expect(pw).toMatch(/[a-z0-9]/);
  });

  it("all generated passwords are unique", () => {
    const passwords = new Set(Array.from({ length: 20 }, () => generatePassword()));
    expect(passwords.size).toBe(20);
  });

  it("respects guaranteed character inclusion (at least one of each enabled type)", () => {
    const pw = generatePassword({ length: 4, upper: true, lower: true, numbers: true, symbols: true });
    expect(pw).toMatch(/[A-Z]/);
    expect(pw).toMatch(/[a-z]/);
    expect(pw).toMatch(/[0-9]/);
    expect(pw).toMatch(/[!@#$%&*+=?-]/);
  });
});