


import { describe, it, expect, vi, beforeEach } from "vitest";
import { setupDOM } from "../helpers/dom-mock";

beforeEach(() => {
  setupDOM(`<html><body></body></html>`, "https://example.com");
});

describe("content-src/scoring-training.ts", () => {
  it("TRAINING_DATASET is a non-empty array", async () => {
    const { TRAINING_DATASET } = await import("../../content-src/scoring-training");
    expect(Array.isArray(TRAINING_DATASET)).toBe(true);
    expect(TRAINING_DATASET.length).toBeGreaterThan(100);
  });

  it("each sample has required fields", async () => {
    const { TRAINING_DATASET } = await import("../../content-src/scoring-training");
    for (const sample of TRAINING_DATASET) {
      expect(sample.label).toBeTruthy();
      expect(sample.site).toBeTruthy();
      expect(sample.attrs).toBeDefined();
      expect(sample.attrs.tagName).toMatch(/^(input|select|textarea)$/);
      expect(sample.expected).toBeTruthy();
    }
  });

  it("IDENTITY_CATEGORIES contains expected categories", async () => {
    const { IDENTITY_CATEGORIES } = await import("../../content-src/scoring-training");
    expect(IDENTITY_CATEGORIES.has("firstName")).toBe(true);
    expect(IDENTITY_CATEGORIES.has("lastName")).toBe(true);
    expect(IDENTITY_CATEGORIES.has("email")).toBe(true);
    expect(IDENTITY_CATEGORIES.has("phone")).toBe(true);
    expect(IDENTITY_CATEGORIES.has("address")).toBe(true);
    expect(IDENTITY_CATEGORIES.has("company")).toBe(true);
  });

  it("CARD_CATEGORIES contains expected categories", async () => {
    const { CARD_CATEGORIES } = await import("../../content-src/scoring-training");
    expect(CARD_CATEGORIES.has("cardNumber")).toBe(true);
    expect(CARD_CATEGORIES.has("cardExpiry")).toBe(true);
    expect(CARD_CATEGORIES.has("cardCvv")).toBe(true);
    expect(CARD_CATEGORIES.has("cardHolder")).toBe(true);
  });

  it("LOGIN_CATEGORIES contains login and password", async () => {
    const { LOGIN_CATEGORIES } = await import("../../content-src/scoring-training");
    expect(LOGIN_CATEGORIES.has("login")).toBe(true);
    expect(LOGIN_CATEGORIES.has("password")).toBe(true);
  });

  it("validateScoring returns a ValidationReport", async () => {
    const { validateScoring } = await import("../../content-src/scoring-training");
    const report = validateScoring();
    expect(report.total).toBeGreaterThan(0);
    expect(report.accuracy).toBeGreaterThanOrEqual(0);
    expect(report.accuracy).toBeLessThanOrEqual(1);
    expect(report.passed + report.failed).toBe(report.total);
    expect(report.categories).toBeDefined();
    expect(Array.isArray(report.failures)).toBe(true);
  });

  it("TRAINING_DATASET contains login, password, card, and identity samples", async () => {
    const { TRAINING_DATASET, LOGIN_CATEGORIES, CARD_CATEGORIES, IDENTITY_CATEGORIES } = await import("../../content-src/scoring-training");
    const loginSamples = TRAINING_DATASET.filter((s) => LOGIN_CATEGORIES.has(s.expected));
    const cardSamples = TRAINING_DATASET.filter((s) => CARD_CATEGORIES.has(s.expected));
    const identitySamples = TRAINING_DATASET.filter((s) => IDENTITY_CATEGORIES.has(s.expected));
    expect(loginSamples.length).toBeGreaterThan(5);
    expect(cardSamples.length).toBeGreaterThan(5);
    expect(identitySamples.length).toBeGreaterThan(5);
  });

  it("validateScoring failures include sample details", async () => {
    const { validateScoring } = await import("../../content-src/scoring-training");
    const report = validateScoring();
    for (const f of report.failures) {
      expect(f.sample).toBeDefined();
      expect(f.expected).toBeTruthy();
      expect(f.got === null || typeof f.got === "string").toBe(true);
      expect(typeof f.detectors).toBe("object");
      expect(typeof f.detectors.isLoginField).toBe("boolean");
      expect(typeof f.detectors.isSearchOrFilter).toBe("boolean");
    }
  });

  it("TRAINING_DATASET uses only defined category values", async () => {
    const { TRAINING_DATASET } = await import("../../content-src/scoring-training");
    const validCategories = new Set([
    "login", "password", "email", "firstName", "lastName", "middleName",
    "fullName", "phone", "address", "address2", "address3", "zip",
    "city", "state", "country", "company", "title", "gender", "jobTitle",
    "department", "bankAccount", "routingNumber", "iban", "bic", "vat",
    "occupation", "cardNumber", "cardExpiry", "cardExpiryMonth",
    "cardExpiryYear", "cardCvv", "cardHolder", "cardType", "birthDate",
    "civility", "ignore", "alias", "search", "captcha"]
    );
    for (const sample of TRAINING_DATASET) {
      expect(validCategories.has(sample.expected)).toBe(true);
    }
  });
});