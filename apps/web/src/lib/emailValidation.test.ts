import { describe, expect, it } from "vitest";
import { isValidEmailAddress } from "./emailValidation";

describe("isValidEmailAddress", () => {
  it("accepts common addresses", () => {
    expect(isValidEmailAddress("alice@example.com")).toBe(true);
    expect(isValidEmailAddress(" a.b+tag@sub.example.co.uk ")).toBe(true);
  });

  it("rejects malformed addresses", () => {
    for (const bad of ["", " ", "alice", "@example.com", "alice@", "alice@example", "a@b@c.com", "a b@example.com", "alice@example..com", "alice@.example.com", "alice@example.com."]) {
      expect(isValidEmailAddress(bad), String(bad)).toBe(false);
    }
  });

  it("bounds length before validating so long inputs stay linear", () => {
    expect(isValidEmailAddress("a".repeat(250) + "@example.com")).toBe(false);
    expect(isValidEmailAddress("a".repeat(200_000) + "@example.com")).toBe(false);
  });
});
