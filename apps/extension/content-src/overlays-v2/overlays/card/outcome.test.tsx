import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, act, cleanup } from "@testing-library/react";
import { overlayManager } from "../../core/OverlayManager";
import { setupDOM } from "../../../../tests/helpers/dom-mock";
import { CardOverlay, isStripeFrameUrl } from "./index";

const outcome = vi.hoisted(() => ({ value: { found: true, failed: [] as string[] } }));

vi.mock("../../../card-detect", () => ({
  fillCardForm: vi.fn(() => true),
  fillCardFormOutcome: vi.fn(async () => outcome.value),
  reautofillCardOnRefocus: vi.fn(() => () => {})
}));

const STRIPE_CHECK = "This form is handled by Stripe: check the fields before you submit.";
const INCOMPLETE = "Incomplete fill: check the fields.";
const CARD_NUMBER = "4111111111111111";
const ENTRY = {
  id: "1",
  username: "TEST HOLDER",
  password: CARD_NUMBER,
  notes: JSON.stringify({ expiry: "12/28", cvv: "123", cardholderName: "TEST HOLDER" })
};
const STRIPE_SRC = "https://js.stripe.com/v3/elements-inner-card-abc.html";

const sendMessage = vi.fn((_message: unknown, callback?: () => void) => callback?.());
const writeText = vi.fn(async (_text: string) => {});

function makeAnchor(tag: "iframe" | "div", src = ""): HTMLElement {
  const el = document.createElement(tag);
  if (tag === "iframe") (el as HTMLIFrameElement).src = src;
  document.body.appendChild(el);
  el.getBoundingClientRect = () =>
    ({ top: 100, left: 40, width: 500, height: 300, right: 540, bottom: 400, x: 40, y: 100, toJSON() {} }) as DOMRect;
  return el;
}

async function settle(action: () => void) {
  await act(async () => {
    action();
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
}

describe("CardOverlay : résultat du remplissage", () => {
  beforeEach(() => {
    setupDOM();
    overlayManager.closeAll();
    outcome.value = { found: true, failed: [] };
    sendMessage.mockClear();
    writeText.mockClear();
    (globalThis as unknown as { chrome: unknown }).chrome = {
      runtime: { sendMessage, lastError: undefined }
    };
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
  });

  afterEach(() => {
    cleanup();
    overlayManager.closeAll();
    document.body.innerHTML = "";
  });

  function openWith(anchor: HTMLElement) {
    render(<CardOverlay />);
    act(() => {
      overlayManager.open("card", { props: { entries: [ENTRY], fieldType: "number", anchor } });
    });
  }

  it("un iframe Stripe reste ouvert, avec la consigne, sans annoncer de succès", async () => {
    openWith(makeAnchor("iframe", STRIPE_SRC));
    await settle(() => (document.querySelector("[data-vk-card-entry]") as HTMLElement).click());
    const dialog = document.querySelector("[data-vk-card]") as HTMLElement;
    expect(dialog).not.toBeNull();
    expect(dialog.textContent).toContain(STRIPE_CHECK);
    expect(document.querySelector("[data-vk-card-copy-number]")).not.toBeNull();
    expect(document.querySelector("[data-vk-card-copy-expiry]")).not.toBeNull();
    expect(document.querySelector("[data-vk-card-copy-cvv]")).not.toBeNull();
  });

  it("un remplissage refusé garde l'overlay ouvert avec le message", async () => {
    outcome.value = { found: true, failed: ["cvv"] };
    openWith(makeAnchor("div"));
    await settle(() => (document.querySelector("[data-vk-card-entry]") as HTMLElement).click());
    const dialog = document.querySelector("[data-vk-card]") as HTMLElement;
    expect(dialog).not.toBeNull();
    expect(dialog.textContent).toContain(INCOMPLETE);
  });

  it("un remplissage confirmé ferme l'overlay", async () => {
    openWith(makeAnchor("div"));
    await settle(() => (document.querySelector("[data-vk-card-entry]") as HTMLElement).click());
    expect(document.querySelector("[data-vk-card]")).toBeNull();
  });

  it("copier le numéro écrit le presse-papiers et demande l'effacement", async () => {
    openWith(makeAnchor("iframe", STRIPE_SRC));
    await settle(() => (document.querySelector("[data-vk-card-entry]") as HTMLElement).click());
    await settle(() => (document.querySelector("[data-vk-card-copy-number]") as HTMLElement).click());
    expect(writeText).toHaveBeenCalledWith(CARD_NUMBER);
    expect(sendMessage).toHaveBeenCalledWith({ type: "SCHEDULE_CLIPBOARD_CLEAR" }, expect.any(Function));
  });
});

describe("isStripeFrameUrl", () => {
  it.each([
    [STRIPE_SRC, true],
    ["https://stripe.com/x", true],
    ["https://evil-stripe.com/x", false],
    ["https://js.stripe.com.evil.example/x", false],
    ["https://example.com/frame.html", false],
    ["", false],
    ["not a url", false]
  ])("%s -> %s", (src, expected) => {
    expect(isStripeFrameUrl(src)).toBe(expected);
  });
});
