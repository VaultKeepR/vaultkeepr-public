import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  markGeneratedPassword,
  isGeneratedPassword,
  clearGeneratedPassword
} from "./generated-password";

const PAGE = "https://shop.example/signup";
const PWD = "Tr0ub4dor&3xyzQ9";

describe("generated-password : mot de passe généré par l'overlay", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-10-18T10:00:00Z"));
    clearGeneratedPassword();
  });
  afterEach(() => {
    clearGeneratedPassword();
    vi.useRealTimers();
  });

  it("reconnaît le mot de passe sur la même page", () => {
    markGeneratedPassword(PWD, PAGE);
    expect(isGeneratedPassword(PWD, PAGE)).toBe(true);
  });

  it("ignore un autre mot de passe", () => {
    markGeneratedPassword(PWD, PAGE);
    expect(isGeneratedPassword("autre-valeur", PAGE)).toBe(false);
  });

  it("ignore une autre page", () => {
    markGeneratedPassword(PWD, PAGE);
    expect(isGeneratedPassword(PWD, "https://other.example/signup")).toBe(false);
  });

  it("ne tient pas compte de l'ancre de la page", () => {
    markGeneratedPassword(PWD, PAGE);
    expect(isGeneratedPassword(PWD, PAGE + "#step-2")).toBe(true);
  });

  it("expire après 15 minutes", () => {
    markGeneratedPassword(PWD, PAGE);
    vi.advanceTimersByTime(16 * 60 * 1000);
    expect(isGeneratedPassword(PWD, PAGE)).toBe(false);
  });

  it("ignore une valeur vide", () => {
    markGeneratedPassword("", PAGE);
    expect(isGeneratedPassword("", PAGE)).toBe(false);
  });
});
