import { describe, it, expect } from "vitest";
import { getPasswordStrength, getEntryTypeIcon } from "./uiHelpers";

describe("getPasswordStrength", () => {
  it("returns 0 for empty password", () => {
    const s = getPasswordStrength("");
    expect(s.strength).toBe(0);
    expect(s.label).toBe("N/A");
  });

  it("returns weak for low-score password", () => {


    const s = getPasswordStrength("abcdefgh");
    expect(s.strength).toBe(1);
    expect(s.label).toBe("Faible");
  });

  it("returns medium for moderate password", () => {

    const s = getPasswordStrength("Abcdef12");
    expect(s.strength).toBe(2);
    expect(s.label).toBe("Moyen");
  });

  it("returns strong for complex password", () => {

    const s = getPasswordStrength("MyStr0ng!Pass");
    expect(s.strength).toBe(3);
    expect(s.label).toBe("Fort");
  });

  it("each strength level has a valid color", () => {
    expect(getPasswordStrength("a").color).toMatch(/^#[0-9a-f]{6}$/);
    expect(getPasswordStrength("Abcdef12").color).toMatch(/^#[0-9a-f]{6}$/);
    expect(getPasswordStrength("MyStr0ng!Pass").color).toMatch(/^#[0-9a-f]{6}$/);
  });
});

describe("getEntryTypeIcon", () => {
  it("returns 'user' for identity", () => {
    expect(getEntryTypeIcon("identity")).toBe("user");
  });

  it("returns 'key' for password", () => {
    expect(getEntryTypeIcon("password")).toBe("key");
  });

  it("returns 'credit-card' for card", () => {
    expect(getEntryTypeIcon("card")).toBe("credit-card");
  });

  it("returns 'file-text' for note", () => {
    expect(getEntryTypeIcon("note")).toBe("file-text");
  });

  it("returns 'key' for unknown type", () => {
    expect(getEntryTypeIcon("unknown")).toBe("key");
  });
});