import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, act, cleanup } from "@testing-library/react";
import { overlayManager } from "../../core/OverlayManager";
import { setupDOM } from "../../../../tests/helpers/dom-mock";
import { CardOverlay } from "./index";

vi.mock("../../../card-detect", () => ({
  fillCardForm: vi.fn(),
  reautofillCardOnRefocus: vi.fn(() => () => {})
}));

// Formulaire de paiement dans une iframe, plus bas dans la page : l'overlay doit se placer
// par rapport à l'iframe (et au champ réel s'il est mesuré), jamais en coordonnées absolues
// de la fenêtre.

const ENTRY = { id: "1", password: "4242424242424242", notes: "{}" };

function iframeAt(top: number, left: number, width: number, height: number): HTMLIFrameElement {
  const frame = document.createElement("iframe");
  frame.src = "https://pay.example.test/frame.html";
  document.body.appendChild(frame);
  frame.getBoundingClientRect = () =>
    ({ top, left, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON() {} }) as DOMRect;
  return frame;
}

describe("CardOverlay : position dans une iframe", () => {
  beforeEach(() => {
    setupDOM();
    overlayManager.closeAll();
    (globalThis as unknown as {chrome: unknown;}).chrome = {
      runtime: { sendMessage: vi.fn(), lastError: undefined }
    };
    Object.defineProperty(window, "innerHeight", { configurable: true, value: 800 });
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 1024 });
  });

  afterEach(() => {
    cleanup();
    overlayManager.closeAll();
    document.body.innerHTML = "";
  });

  it("place l'overlay sous le champ réel mesuré dans l'iframe", () => {
    const iframe = iframeAt(400, 40, 500, 300);
    render(<CardOverlay />);
    act(() => {
      overlayManager.open("card", {
        props: { entries: [ENTRY], fieldType: "number", anchor: iframe },
        position: { precomputedRect: { top: 120, left: 10, width: 300, height: 40 } }
      });
    });
    const dialog = document.querySelector("[data-vk-card]") as HTMLElement;
    // champ réel : 400 + 120 = 520 (haut) et 520 + 40 = 560 (bas), plus 8 px d'espace
    expect(parseFloat(dialog.style.top)).toBe(568);
  });

  it("sans mesure, place l'overlay dans la zone de l'iframe, pas en haut de la fenêtre", () => {
    const iframe = iframeAt(400, 40, 500, 300);
    render(<CardOverlay />);
    act(() => {
      overlayManager.open("card", {
        props: { entries: [ENTRY], fieldType: "number", anchor: iframe }
      });
    });
    const dialog = document.querySelector("[data-vk-card]") as HTMLElement;
    expect(parseFloat(dialog.style.top)).toBeGreaterThanOrEqual(400);
  });
});
