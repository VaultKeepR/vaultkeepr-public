



import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, act, cleanup, fireEvent } from "@testing-library/react";
import { overlayManager } from "../../core/OverlayManager";
import { setActiveAnchor } from "../../core/useAnchor";
import { setupDOM } from "../../../../tests/helpers/dom-mock";

vi.mock("../../../card-detect", () => ({
  fillCardForm: vi.fn(),
  reautofillCardOnRefocus: vi.fn(() => () => {})
}));








function expectColor(html: string, hex: string): void {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  const rgb = `rgb(${r}, ${g}, ${b})`;
  const ok = html.includes(hex) || html.includes(rgb);
  if (!ok) {
    throw new Error(`Expected color ${hex} (or ${rgb}) in: ${html.slice(0, 200)}…`);
  }
}

function expectNoColor(html: string, hex: string): void {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  const rgb = `rgb(${r}, ${g}, ${b})`;
  const bad = html.includes(hex) || html.includes(rgb);
  if (bad) {
    throw new Error(`Did NOT expect color ${hex} (or ${rgb}) in: ${html.slice(0, 200)}…`);
  }
}

import { CardOverlay } from "./index";

describe("CardOverlay", () => {
  let anchor: HTMLElement;
  const sendMessage = vi.fn((_msg: unknown, cb: (res: unknown) => void) => cb({ ok: true }));

  beforeEach(() => {
    setupDOM();
    overlayManager.closeAll();
    anchor = document.createElement("input");
    document.body.appendChild(anchor);
    setActiveAnchor(anchor);
    (globalThis as unknown as {chrome: unknown;}).chrome = {
      runtime: { sendMessage, lastError: undefined }
    };
    sendMessage.mockClear();
  });
  afterEach(() => {
    cleanup();
    setActiveAnchor(null);
    anchor.remove();
    vi.useRealTimers();
  });

  it("renders nothing when card is closed", () => {
    render(<CardOverlay />);
    expect(document.querySelector("[data-vk-card]")).toBeNull();
  });

  it("renders the title when opened", () => {
    render(<CardOverlay />);
    act(() => {
      overlayManager.open("card", { props: { entries: [] } });
    });
    const dialog = document.querySelector("[data-vk-card]") as HTMLElement;
    expect(dialog).not.toBeNull();
    expect(dialog.textContent).toContain("Payment");
  });

  it("renders an empty state when no entries", () => {
    render(<CardOverlay />);
    act(() => {
      overlayManager.open("card", { props: { entries: [] } });
    });
    const empty = document.querySelector("[data-vk-card-empty]") as HTMLElement;
    expect(empty).not.toBeNull();
    expect(empty.textContent).toContain("No card saved");
  });

  it("renders one button per entry", () => {
    render(<CardOverlay />);
    act(() => {
      overlayManager.open("card", {
        props: {
          entries: [
          { id: "1", folder: "cartes", username: "Alice", password: "4111111111111111", notes: JSON.stringify({ brand: "visa", last4: "1111" }) },
          { id: "2", folder: "cartes", username: "Bob", password: "5500000000000004", notes: JSON.stringify({ brand: "mastercard", last4: "0004" }) }]

        }
      });
    });
    const entryBtns = document.querySelectorAll("[data-vk-card-entry]");
    expect(entryBtns.length).toBe(2);
  });

  it("shows cardholder name and last 4 from notes JSON", () => {
    render(<CardOverlay />);
    act(() => {
      overlayManager.open("card", {
        props: {
          entries: [
          { id: "1", folder: "cartes", username: "alice", password: "4111111111111111", notes: JSON.stringify({ brand: "visa", last4: "1111", cardholderName: "Alice Wonderland" }) }]

        }
      });
    });
    const entryBtn = document.querySelector("[data-vk-card-entry]") as HTMLElement;
    expect(entryBtn.textContent).toContain("Alice Wonderland");
    expect(entryBtn.textContent).toContain("1111");
  });

  it("sends FILL_CARD on entry click and closes", async () => {
    render(<CardOverlay />);
    act(() => {
      overlayManager.open("card", {
        props: {
          entries: [
          { id: "1", folder: "cartes", username: "alice", password: "4111111111111111", notes: JSON.stringify({ brand: "visa", last4: "1111", expiry: "12/30", cvv: "123" }) }]

        }
      });
    });
    const entryBtn = document.querySelector("[data-vk-card-entry]") as HTMLButtonElement;
    await act(async () => {
      fireEvent.click(entryBtn);
    });
    expect(sendMessage).toHaveBeenCalledTimes(1);
    expect(sendMessage.mock.calls[0][0]).toMatchObject({
      type: "FILL_CARD",
      card: {
        fullNumber: "4111111111111111",
        expiry: "12/30",
        cvv: "123",
        cardholderName: ""
      }
    });
    expect(overlayManager.isOpen("card")).toBe(false);
  });

  it("closes on X click", () => {
    render(<CardOverlay />);
    act(() => {
      overlayManager.open("card", { props: { entries: [] } });
    });
    const closeBtn = document.querySelector(
      "[data-vk-card-close]"
    ) as HTMLButtonElement;
    act(() => {
      closeBtn.click();
    });
    expect(overlayManager.isOpen("card")).toBe(false);
  });









  describe("brand logo rendering (regression)", () => {
    it("renders the popup CardBrandLogo for a stored 'visa' brand", () => {
      render(<CardOverlay />);
      act(() => {
        overlayManager.open("card", {
          props: {
            entries: [
            { id: "1", folder: "cartes", username: "Alice", password: "4111111111111111", notes: JSON.stringify({ brand: "visa", last4: "1111" }) }]

          }
        });
      });
      const entryBtn = document.querySelector("[data-vk-card-entry]") as HTMLElement;
      const svg = entryBtn.querySelector("svg");
      expect(svg).not.toBeNull();





      expectColor(svg!.outerHTML, "#1A1F71");
    });

    it("renders the popup CardBrandLogo for a stored 'mastercard' brand (3-circle lens, not diamond)", () => {
      render(<CardOverlay />);
      act(() => {
        overlayManager.open("card", {
          props: {
            entries: [
            { id: "1", folder: "cartes", username: "Bob", password: "5500000000000004", notes: JSON.stringify({ brand: "mastercard", last4: "0004" }) }]

          }
        });
      });
      const entryBtn = document.querySelector("[data-vk-card-entry]") as HTMLElement;
      const svg = entryBtn.querySelector("svg");
      expect(svg).not.toBeNull();





      expectColor(svg!.outerHTML, "#EB001B");
      expectColor(svg!.outerHTML, "#F79E1B");
      expectColor(svg!.outerHTML, "#FF5F00");
      const paths = svg!.querySelectorAll("path");
      expect(paths.length).toBeGreaterThanOrEqual(3);
    });

    it("renders the popup CardBrandLogo for a stored 'amex' brand", () => {
      render(<CardOverlay />);
      act(() => {
        overlayManager.open("card", {
          props: {
            entries: [
            { id: "1", folder: "cartes", username: "Carol", password: "371111111111111", notes: JSON.stringify({ brand: "amex", last4: "1111" }) }]

          }
        });
      });
      const entryBtn = document.querySelector("[data-vk-card-entry]") as HTMLElement;
      const svg = entryBtn.querySelector("svg");
      expect(svg).not.toBeNull();

      expectColor(svg!.outerHTML, "#2E77BB");
    });

    it("renders the popup CardBrandLogo for a stored 'discover' brand", () => {
      render(<CardOverlay />);
      act(() => {
        overlayManager.open("card", {
          props: {
            entries: [
            { id: "1", folder: "cartes", username: "Dave", password: "6011111111111117", notes: JSON.stringify({ brand: "discover", last4: "1117" }) }]

          }
        });
      });
      const entryBtn = document.querySelector("[data-vk-card-entry]") as HTMLElement;
      const svg = entryBtn.querySelector("svg");
      expect(svg).not.toBeNull();
      expectColor(svg!.outerHTML, "#FF6000");
    });

    it("re-derives the brand from the BIN when notes.brand is missing (visa)", () => {
      render(<CardOverlay />);
      act(() => {
        overlayManager.open("card", {
          props: {
            entries: [




            { id: "1", folder: "cartes", username: "Eve", password: "4111111111111111", notes: "{}" }]

          }
        });
      });
      const entryBtn = document.querySelector("[data-vk-card-entry]") as HTMLElement;
      const svg = entryBtn.querySelector("svg");
      expect(svg).not.toBeNull();
      expectColor(svg!.outerHTML, "#1A1F71");
    });

    it("re-derives the brand from the BIN when notes.brand is missing (mastercard)", () => {
      render(<CardOverlay />);
      act(() => {
        overlayManager.open("card", {
          props: {
            entries: [
            { id: "1", folder: "cartes", username: "Frank", password: "5500000000000004", notes: "{}" }]

          }
        });
      });
      const entryBtn = document.querySelector("[data-vk-card-entry]") as HTMLElement;
      const svg = entryBtn.querySelector("svg");
      expect(svg).not.toBeNull();
      expectColor(svg!.outerHTML, "#EB001B");
      expectColor(svg!.outerHTML, "#F79E1B");
    });

    it("renders a generic card icon for unrecognized brands (Maestro BIN 6759)", () => {
      render(<CardOverlay />);
      act(() => {
        overlayManager.open("card", {
          props: {
            entries: [





            { id: "1", folder: "cartes", username: "Grace", password: "6759111111111111", notes: "{}" }]

          }
        });
      });
      const entryBtn = document.querySelector("[data-vk-card-entry]") as HTMLElement;
      const svg = entryBtn.querySelector("svg");
      expect(svg).not.toBeNull();



      expectColor(svg!.outerHTML, "#3a3232");
      expectColor(svg!.outerHTML, "#1f1818");

      expectNoColor(svg!.outerHTML, "#1A1F71");
      expectNoColor(svg!.outerHTML, "#EB001B");
      expectNoColor(svg!.outerHTML, "#2E77BB");
      expectNoColor(svg!.outerHTML, "#FF6000");
    });

    it("ignores invalid stored brand values and re-derives from BIN", () => {
      render(<CardOverlay />);
      act(() => {
        overlayManager.open("card", {
          props: {
            entries: [


            { id: "1", folder: "cartes", username: "Henry", password: "4111111111111111", notes: JSON.stringify({ brand: "garbage" }) }]

          }
        });
      });
      const entryBtn = document.querySelector("[data-vk-card-entry]") as HTMLElement;
      const svg = entryBtn.querySelector("svg");
      expect(svg).not.toBeNull();

      expectColor(svg!.outerHTML, "#1A1F71");
    });

    it("still uses the stored brand when it is one of the four canonical names", () => {
      render(<CardOverlay />);
      act(() => {
        overlayManager.open("card", {
          props: {
            entries: [


            { id: "1", folder: "cartes", username: "Iris", password: "4111111111111111", notes: JSON.stringify({ brand: "mastercard", last4: "1111" }) }]

          }
        });
      });
      const entryBtn = document.querySelector("[data-vk-card-entry]") as HTMLElement;
      const svg = entryBtn.querySelector("svg");
      expect(svg).not.toBeNull();

      expectColor(svg!.outerHTML, "#EB001B");
    });
  });









  describe("anchor race regression", () => {
    function mockRect(el: HTMLElement, top: number, left: number, width: number, height: number) {
      Object.defineProperty(el, "getBoundingClientRect", {
        configurable: true,
        value: (): DOMRect => ({
          width,
          height,
          top,
          left,
          right: left + width,
          bottom: top + height,
          x: left,
          y: top,
          toJSON: () => ({})
        })
      });
    }

    it("uses the explicit anchor from props even if the v2 store has a different anchor", () => {
      const v2Anchor = document.createElement("input");
      v2Anchor.type = "text";
      document.body.appendChild(v2Anchor);
      mockRect(v2Anchor, 10, 10, 200, 30);
      setActiveAnchor(v2Anchor);

      const explicitAnchor = document.createElement("input");
      explicitAnchor.type = "tel";
      document.body.appendChild(explicitAnchor);
      mockRect(explicitAnchor, 500, 500, 250, 40);

      render(<CardOverlay />);
      act(() => {
        overlayManager.open("card", {
          props: { entries: [], anchor: explicitAnchor }
        });
      });

      const dialog = document.querySelector("[data-vk-card]") as HTMLElement;
      expect(dialog).not.toBeNull();


      expect(Number(dialog.style.top.replace("px", ""))).toBe(548);
      expect(dialog.style.right).toBe("");

      explicitAnchor.remove();
      v2Anchor.remove();
    });

    it("pins the overlay to the top-right edge when neither spec.anchor nor v2 store has an anchor", () => {
      setActiveAnchor(null);
      render(<CardOverlay />);
      act(() => {
        overlayManager.open("card", { props: { entries: [], anchor: null } });
      });
      const dialog = document.querySelector("[data-vk-card]") as HTMLElement;
      expect(dialog).not.toBeNull();





      expect(dialog.style.top).toBe("16px");
      expect(dialog.style.right).toBe("16px");
      expect(dialog.style.left).toBe("");
      expect(dialog.style.transform).toBe("");
    });
  });
});