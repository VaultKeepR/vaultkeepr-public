import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { setupDOM, makeInput } from "./test-helper";

// Remplissage carte déclenché par un clic. La recherche des champs ne doit pas s'arrêter
// avant le formulaire carte. Avec l'ancien budget de 50 ms, une page qui a beaucoup de champs
// avant le formulaire carte coupait la recherche : rien, ou seulement le numéro, était rempli.

function addNonCardFields(count: number): void {
  for (let i = 0; i < count; i++) {
    makeInput({ type: "text", name: `field-${i}` });
  }
}

function addCardForm() {
  const num = makeInput({ type: "text", name: "cc", autocomplete: "cc-number" });
  const exp = makeInput({ type: "text", name: "exp", autocomplete: "cc-exp" });
  const cvv = makeInput({ type: "text", name: "cvv", autocomplete: "cc-csc" });
  return { num, exp, cvv };
}

describe("fillCardForm : budget de recherche", () => {
  beforeEach(() => {
    setupDOM();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("remplit le formulaire carte sans champ avant lui (témoin)", async () => {
    const { num, exp, cvv } = addCardForm();
    const { fillCardForm } = await import("./card-detect");
    const ok = fillCardForm({ fullNumber: "4111111111111111", expiry: "12/28", cvv: "123", cardholderName: "TEST HOLDER" });
    expect(ok).toBe(true);
    expect(num.value).toBe("4111111111111111");
    expect(exp.value).toBe("12/28");
    expect(cvv.value).toBe("123");
  });

  it("remplit tous les champs carte après 60 champs sans rapport", async () => {
    addNonCardFields(60);
    const { num, exp, cvv } = addCardForm();
    // Chaque lecture d'horloge avance de 1 ms : le budget de 50 ms est atteint vers le 50e champ.
    let now = 1000;
    vi.spyOn(performance, "now").mockImplementation(() => (now += 1));
    const { fillCardForm } = await import("./card-detect");
    const ok = fillCardForm({ fullNumber: "4111111111111111", expiry: "12/28", cvv: "123", cardholderName: "TEST HOLDER" });
    expect(ok).toBe(true);
    expect(num.value).toBe("4111111111111111");
    expect(exp.value).toBe("12/28");
    expect(cvv.value).toBe("123");
  });
});
