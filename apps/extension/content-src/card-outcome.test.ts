import { describe, it, expect, beforeEach, vi } from "vitest";
import { setupDOM, makeInput } from "./test-helper";

// La page refuse le CVV (écriture annulée) : le résultat doit le signaler,
// pour que l'overlay reste ouvert au lieu de se fermer comme si tout était rempli.
vi.mock("./fill-handler", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./fill-handler")>();
  return {
    ...actual,
    simulateUserFill: vi.fn(async (el: HTMLElement) => ({
      ok: (el as HTMLInputElement).name !== "cvv",
      strategy: "setter" as const,
      attempts: 1
    }))
  };
});

import { fillCardFormOutcome } from "./card-detect";

const CARD = { fullNumber: "4111111111111111", expiry: "12/28", cvv: "123", cardholderName: "TEST HOLDER" };

describe("fillCardFormOutcome", () => {
  beforeEach(() => {
    setupDOM();
  });

  it("indique found:false quand la page n'a pas de champ carte", async () => {
    makeInput({ type: "text", name: "promo" });
    expect(await fillCardFormOutcome(CARD)).toEqual({ found: false, failed: [] });
  });

  it("signale le CVV que la page n'a pas confirmé", async () => {
    makeInput({ type: "text", name: "cc", autocomplete: "cc-number" });
    makeInput({ type: "text", name: "exp", autocomplete: "cc-exp" });
    makeInput({ type: "text", name: "cvv", autocomplete: "cc-csc" });
    expect(await fillCardFormOutcome(CARD)).toEqual({ found: true, failed: ["cvv"] });
  });

  it("ne signale aucun échec quand tous les champs sont confirmés", async () => {
    makeInput({ type: "text", name: "cc", autocomplete: "cc-number" });
    makeInput({ type: "text", name: "exp", autocomplete: "cc-exp" });
    expect(await fillCardFormOutcome(CARD)).toEqual({ found: true, failed: [] });
  });
});
