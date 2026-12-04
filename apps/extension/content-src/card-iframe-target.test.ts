import { describe, it, expect, beforeEach, beforeAll, afterAll } from "vitest";
import { findIframeCardTarget } from "./card-detect";

// Une iframe de paiement reçoit une valeur de carte (numéro, CVV, date, titulaire, marque).
// Si le champ cible n'est pas trouvé, la valeur ne doit JAMAIS atterrir dans un autre champ
// visible (code promo, e-mail, recherche).

beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, "offsetWidth", { configurable: true, get() { return 120; } });
  Object.defineProperty(HTMLElement.prototype, "offsetHeight", { configurable: true, get() { return 30; } });
});

afterAll(() => {
  delete (HTMLElement.prototype as any).offsetWidth;
  delete (HTMLElement.prototype as any).offsetHeight;
});

beforeEach(() => {
  document.body.innerHTML = "";
});

describe("findIframeCardTarget", () => {
  it("trouve le champ numéro par son autocomplete (témoin)", () => {
    document.body.innerHTML = `<input type="text" name="number" autocomplete="cc-number">`;
    expect(findIframeCardTarget("cc-number", "cc-number")).toBe(document.querySelector("input"));
  });

  it("ne renvoie aucun champ pour une marque absente du formulaire", () => {
    document.body.innerHTML = `<input type="text" name="promo">`;
    expect(findIframeCardTarget("cc-type", "cc-type")).toBeNull();
  });

  it("ne renvoie aucun champ pour un CVV introuvable", () => {
    document.body.innerHTML = `<input type="text" name="promo">`;
    expect(findIframeCardTarget("cc-csc", "cc-csc")).toBeNull();
  });

  it("garde le repli pour les champs texte généraux (témoin)", () => {
    document.body.innerHTML = `<input type="text" name="promo">`;
    expect(findIframeCardTarget("text", "")).toBe(document.querySelector("input"));
  });

  it("cible le champ mois d'expiration séparé", () => {
    document.body.innerHTML = `
      <input type="text" name="promo">
      <input type="text" name="exp-month" autocomplete="cc-exp-month">
      <input type="text" name="exp-year" autocomplete="cc-exp-year">`;
    const month = document.querySelector("[autocomplete='cc-exp-month']")!;
    const year = document.querySelector("[autocomplete='cc-exp-year']")!;
    expect(findIframeCardTarget("cc-exp-month", "cc-exp-month")).toBe(month);
    expect(findIframeCardTarget("cc-exp-year", "cc-exp-year")).toBe(year);
  });

  it("ne renvoie pas le champ mois pour une date d'expiration combinée", () => {
    document.body.innerHTML = `
      <input type="text" name="exp-month" autocomplete="cc-exp-month">
      <input type="text" name="exp" autocomplete="cc-exp">`;
    const combined = document.querySelector("[autocomplete='cc-exp']")!;
    expect(findIframeCardTarget("cc-exp", "cc-exp")).toBe(combined);
  });
});
