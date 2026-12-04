import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, act, cleanup } from "@testing-library/react";
import { overlayManager } from "../../core/OverlayManager";
import { setupDOM } from "../../../../tests/helpers/dom-mock";
import { CardOverlay } from "./index";

vi.mock("../../../card-detect", () => ({
  fillCardForm: vi.fn(() => true),
  fillCardFormOutcome: vi.fn(async () => ({ found: true, failed: [] })),
  reautofillCardOnRefocus: vi.fn(() => () => {})
}));

// Le nom affiché d'une carte suit la règle du popup : le nom choisi à l'enregistrement,
// sinon la marque. Le titulaire ne remplace jamais le nom de la carte.
const NUMBER = "4242424242424242";

function makeAnchor(): HTMLElement {
  const el = document.createElement("div");
  document.body.appendChild(el);
  el.getBoundingClientRect = () =>
    ({ top: 100, left: 40, width: 500, height: 300, right: 540, bottom: 400, x: 40, y: 100, toJSON() {} }) as DOMRect;
  return el;
}

function rowText(entry: Record<string, unknown>): string {
  render(<CardOverlay />);
  act(() => {
    overlayManager.open("card", { props: { entries: [entry], fieldType: "number", anchor: makeAnchor() } });
  });
  const row = document.querySelector("[data-vk-card-entry]") as HTMLElement;
  return row.textContent || "";
}

describe("CardOverlay : nom affiché d'une carte", () => {
  beforeEach(() => {
    setupDOM();
    overlayManager.closeAll();
  });

  afterEach(() => {
    cleanup();
    overlayManager.closeAll();
    document.body.innerHTML = "";
  });

  it("affiche le nom choisi pour la carte, pas le titulaire", () => {
    const text = rowText({
      id: "1", folder: "cartes", username: "Carte perso", password: NUMBER,
      notes: JSON.stringify({ cardTitle: "Carte perso", cardholderName: "JEAN DUPONT", expiry: "12/28", cvv: "123" })
    });
    expect(text).toContain("Carte perso");
    expect(text).not.toContain("JEAN DUPONT");
  });

  it("sans nom choisi, garde le titulaire comme avant", () => {
    const text = rowText({
      id: "2", folder: "cartes", username: "Visa •••• 4242", password: NUMBER,
      notes: JSON.stringify({ cardholderName: "JEAN DUPONT", expiry: "12/28", cvv: "123" })
    });
    expect(text).toContain("JEAN DUPONT");
  });

  it("sans nom ni titulaire, affiche la marque sans répéter les chiffres", () => {
    const text = rowText({
      id: "4", folder: "cartes", username: "Visa •••• 4242", password: NUMBER,
      notes: JSON.stringify({ expiry: "12/28", cvv: "123" })
    });
    expect(text).toBe("Visa•••• 4242");
  });

  it("un titre enregistré dans les notes prime sur le libellé automatique", () => {
    const text = rowText({
      id: "3", folder: "cartes", username: "Visa •••• 4242", password: NUMBER,
      notes: JSON.stringify({ cardTitle: "Perso", expiry: "12/28", cvv: "123" })
    });
    expect(text).toContain("Perso");
  });
});
