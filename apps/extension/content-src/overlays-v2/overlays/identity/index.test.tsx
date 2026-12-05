



import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, act, cleanup, fireEvent } from "@testing-library/react";
import { overlayManager } from "../../core/OverlayManager";
import { setActiveAnchor } from "../../core/useAnchor";
import { setupDOM } from "../../../../tests/helpers/dom-mock";

const fillIdentityForm = vi.fn<(...args: unknown[]) => Promise<boolean>>(() => Promise.resolve(true));
const requestFillIdentityInIframe = vi.fn<(...args: unknown[]) => Promise<boolean>>(() => Promise.resolve(true));
vi.mock("../../../iframe-messenger", () => ({
  requestFillIdentityInIframe: (...args: unknown[]) => requestFillIdentityInIframe(...args)
}));

vi.mock("../../../identity-fill", () => ({
  fillIdentityForm: (...args: unknown[]) => fillIdentityForm(...args)
}));

import { IdentityOverlay } from "./index";

describe("IdentityOverlay", () => {
  let anchor: HTMLElement;

  beforeEach(() => {
    setupDOM();
    overlayManager.closeAll();
    anchor = document.createElement("input");
    document.body.appendChild(anchor);
    setActiveAnchor(anchor);
    fillIdentityForm.mockClear();
    fillIdentityForm.mockResolvedValue(true);
    requestFillIdentityInIframe.mockReset();
    requestFillIdentityInIframe.mockResolvedValue(true);
  });
  afterEach(() => {
    cleanup();
    setActiveAnchor(null);
    anchor.remove();
    vi.useRealTimers();
  });

  it("renders nothing when identity is closed", () => {
    render(<IdentityOverlay />);
    expect(document.querySelector("[data-vk-identity]")).toBeNull();
  });

  it("renders the title and empty state when opened with no entries", () => {
    render(<IdentityOverlay />);
    act(() => {
      overlayManager.open("identity", { props: { entries: [] } });
    });
    const dialog = document.querySelector("[data-vk-identity]") as HTMLElement;
    expect(dialog).not.toBeNull();
    expect(dialog.textContent).toContain("Choose an identity");
    const empty = document.querySelector("[data-vk-identity-empty]") as HTMLElement;
    expect(empty).not.toBeNull();
    expect(empty.textContent).toContain("No identities");
  });

  it("renders one button per entry with name + email", () => {
    render(<IdentityOverlay />);
    act(() => {
      overlayManager.open("identity", {
        props: {
          entries: [
          { id: "1", folder: "identities", username: "alice", notes: JSON.stringify({ firstName: "Alice", lastName: "Wonder", email: "alice@example.com" }) },
          { id: "2", folder: "identity", username: "bob", notes: JSON.stringify({ firstName: "Bob", lastName: "Builder", email: "bob@example.com" }) }]

        }
      });
    });
    const entryBtns = document.querySelectorAll("[data-vk-identity-entry]");
    expect(entryBtns.length).toBe(2);
    expect(entryBtns[0].textContent).toContain("Alice Wonder");
    expect(entryBtns[0].textContent).toContain("alice@example.com");
  });

  it("uses username as name fallback when no firstName/lastName", () => {
    render(<IdentityOverlay />);
    act(() => {
      overlayManager.open("identity", {
        props: { entries: [{ id: "1", folder: "identities", username: "fallback-user", notes: "{}" }] }
      });
    });
    const entryBtn = document.querySelector("[data-vk-identity-entry]") as HTMLElement;
    expect(entryBtn.textContent).toContain("fallback-user");
  });

  it("calls fillIdentityForm on entry click and closes", async () => {
    render(<IdentityOverlay />);
    act(() => {
      overlayManager.open("identity", {
        props: {
          entries: [
          { id: "1", folder: "identities", notes: JSON.stringify({ firstName: "A", lastName: "B", email: "a@b.com" }) }]

        }
      });
    });
    const entryBtn = document.querySelector("[data-vk-identity-entry]") as HTMLButtonElement;
    await act(async () => {
      fireEvent.click(entryBtn);
    });
    expect(fillIdentityForm).toHaveBeenCalledTimes(1);
    expect(fillIdentityForm.mock.calls[0][0]).toEqual({ firstName: "A", lastName: "B", email: "a@b.com" });
    expect(overlayManager.isOpen("identity")).toBe(false);
  });

  it.each([true, false])("awaits identity iframe acknowledgement (success=%s)", async (success) => {
    let resolve!: (ok: boolean) => void;
    requestFillIdentityInIframe.mockReturnValueOnce(new Promise<boolean>((done) => { resolve = done; }));
    render(<IdentityOverlay />);
    act(() => overlayManager.open("identity", {
      props: { anchor, sourceFrameId: 42, entries: [{ id: "1", folder: "identities", notes: JSON.stringify({ firstName: "A", email: "a@example.com" }) }] }
    }));
    await act(async () => fireEvent.click(document.querySelector("[data-vk-identity-entry]")!));
    await vi.waitFor(() => expect(requestFillIdentityInIframe).toHaveBeenCalledTimes(1));
    expect(overlayManager.isOpen("identity")).toBe(true);
    expect((document.querySelector("[data-vk-identity-entry]") as HTMLButtonElement).disabled).toBe(true);
    expect(fillIdentityForm).not.toHaveBeenCalled();
    await act(async () => resolve(success));
    expect(overlayManager.isOpen("identity")).toBe(!success);
    expect(overlayManager.isOpen("toast")).toBe(false);
  });

  it("closes on X click", () => {
    render(<IdentityOverlay />);
    act(() => {
      overlayManager.open("identity", { props: { entries: [] } });
    });
    const closeBtn = document.querySelector(
      "[data-vk-identity-close]"
    ) as HTMLButtonElement;
    act(() => {
      closeBtn.click();
    });
    expect(overlayManager.isOpen("identity")).toBe(false);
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
      explicitAnchor.type = "text";
      document.body.appendChild(explicitAnchor);
      mockRect(explicitAnchor, 500, 500, 250, 40);

      render(<IdentityOverlay />);
      act(() => {
        overlayManager.open("identity", {
          props: { entries: [], anchor: explicitAnchor }
        });
      });

      const dialog = document.querySelector("[data-vk-identity]") as HTMLElement;
      expect(dialog).not.toBeNull();


      expect(Number(dialog.style.top.replace("px", ""))).toBe(548);
      expect(dialog.style.right).toBe("");

      explicitAnchor.remove();
      v2Anchor.remove();
    });

    it("pins the overlay to the top-right edge when neither spec.anchor nor v2 store has an anchor", () => {
      setActiveAnchor(null);
      render(<IdentityOverlay />);
      act(() => {
        overlayManager.open("identity", { props: { entries: [], anchor: null } });
      });
      const dialog = document.querySelector("[data-vk-identity]") as HTMLElement;
      expect(dialog).not.toBeNull();



      expect(dialog.style.top).toBe("16px");
      expect(dialog.style.right).toBe("16px");
      expect(dialog.style.left).toBe("");
      expect(dialog.style.transform).toBe("");
    });
  });
});