



import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, act, cleanup, fireEvent } from "@testing-library/react";
import { overlayManager } from "../../core/OverlayManager";
import { setActiveAnchor } from "../../core/useAnchor";
import { setupDOM } from "../../../../tests/helpers/dom-mock";

vi.mock("../../../overlay-actions", () => ({
  generateAndFillPassword: vi.fn()
}));

const fillForm = vi.hoisted(() => vi.fn<(...args: unknown[]) => Promise<boolean>>(() => Promise.resolve(true)));
const simulateUserFill = vi.hoisted(() => vi.fn<(...args: unknown[]) => Promise<boolean>>(() => Promise.resolve(false)));
vi.mock("../../../fill-handler", () => ({
  fillForm: (...args: unknown[]) => fillForm(...args),
  simulateUserFill: (...args: unknown[]) => simulateUserFill(...args)
}));

import { ChangePasswordOverlay } from "./index";

describe("ChangePasswordOverlay", () => {
  let anchor: HTMLElement;
  let pwField: HTMLInputElement;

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

  beforeEach(() => {
    setupDOM();
    overlayManager.closeAll();
    fillForm.mockReset();
    fillForm.mockResolvedValue(true);
    simulateUserFill.mockClear();
    anchor = document.createElement("input");
    document.body.appendChild(anchor);
    setActiveAnchor(anchor);
    pwField = document.createElement("input");
    pwField.type = "password";
    document.body.appendChild(pwField);



    mockRect(pwField, 10, 10, 200, 30);
  });
  afterEach(() => {
    cleanup();
    setActiveAnchor(null);
    anchor.remove();
    pwField.remove();
    vi.useRealTimers();
  });

  it("renders nothing when changePassword is closed", () => {
    render(<ChangePasswordOverlay />);
    expect(document.querySelector("[data-vk-change-password]")).toBeNull();
  });

  it("renders the title and 2 buttons when opened with entries", () => {
    render(<ChangePasswordOverlay />);
    act(() => {
      overlayManager.open("changePassword", {
        props: { entries: [{ id: "1", url: "https://x.com", username: "alice", password: "old" }] }
      });
    });
    const dialog = document.querySelector("[data-vk-change-password]") as HTMLElement;
    expect(dialog).not.toBeNull();
    expect(dialog.textContent).toContain("Change password");
    expect(dialog.textContent).toContain("Generate");
    expect(dialog.textContent).toContain("Use current");
    expect(dialog.textContent).toContain("alice");
  });

  it("closes on X click", () => {
    render(<ChangePasswordOverlay />);
    act(() => {
      overlayManager.open("changePassword", { props: { entries: [] } });
    });
    const closeBtn = document.querySelector(
      "[data-vk-change-password-close]"
    ) as HTMLButtonElement;
    act(() => {
      closeBtn.click();
    });
    expect(overlayManager.isOpen("changePassword")).toBe(false);
  });

  it("passes URL and explicit anchor to the guarded current-password action", async () => {
    render(<ChangePasswordOverlay />);
    act(() => overlayManager.open("changePassword", {
      props: { anchor: pwField, entries: [{ id: "1", url: "https://x.com", username: "alice", password: "current-pw" }] }
    }));
    await act(async () => fireEvent.click(document.querySelector("[data-vk-change-password-current]")!));
    expect(fillForm).toHaveBeenCalledWith({ username: "alice", oldPassword: "current-pw", newPassword: "current-pw", entryUrl: "https://x.com", anchor: pwField });
    expect(simulateUserFill).not.toHaveBeenCalled();
    expect(overlayManager.isOpen("changePassword")).toBe(false);
  });

  it("disables 'Use current' when no entries", () => {
    render(<ChangePasswordOverlay />);
    act(() => {
      overlayManager.open("changePassword", { props: { entries: [] } });
    });
    const currentBtn = document.querySelector(
      "[data-vk-change-password-current]"
    ) as HTMLButtonElement;
    expect(currentBtn.disabled).toBe(true);
  });

  it("renders an entry button for each vault entry", () => {
    render(<ChangePasswordOverlay />);
    act(() => {
      overlayManager.open("changePassword", {
        props: {
          entries: [
          { id: "1", url: "https://x.com", username: "alice", password: "pw1" },
          { id: "2", url: "https://x.com", username: "bob", password: "pw2" }]

        }
      });
    });
    const entryBtns = document.querySelectorAll("[data-vk-change-password-entry]");
    expect(entryBtns.length).toBe(2);
  });

  it("entry selection goes through guarded old-password fill, not a page-wide setter", async () => {
    const secondPw = document.createElement("input");
    secondPw.type = "password";
    document.body.append(secondPw);
    mockRect(secondPw, 50, 10, 200, 30);
    render(<ChangePasswordOverlay />);
    act(() => overlayManager.open("changePassword", {
      props: { anchor: pwField, entries: [{ id: "1", url: "https://x.com", username: "alice", password: "entry-pw" }] }
    }));
    await act(async () => fireEvent.click(document.querySelector("[data-vk-change-password-entry]")!));
    expect(fillForm).toHaveBeenCalledWith({ username: "alice", oldPassword: "entry-pw", newPassword: "entry-pw", entryUrl: "https://x.com", anchor: pwField });
    expect(simulateUserFill).not.toHaveBeenCalled();
    expect(secondPw.value).toBe("");
    expect(overlayManager.isOpen("changePassword")).toBe(false);
    secondPw.remove();
  });

  it.each(["current", "entry"])("a refused %s old-password fill does not use a setter fallback or close as success", async (action) => {
    fillForm.mockResolvedValueOnce(false);
    render(<ChangePasswordOverlay />);
    act(() => overlayManager.open("changePassword", {
      props: { anchor: pwField, entries: [{ id: "1", url: "https://x.com", username: "alice", password: "entry-pw" }] }
    }));
    await act(async () => fireEvent.click(document.querySelector(`[data-vk-change-password-${action}]`)!));
    expect(fillForm).toHaveBeenCalledTimes(1);
    expect(simulateUserFill).not.toHaveBeenCalled();
    expect(pwField.value).toBe("");
    expect(overlayManager.isOpen("changePassword")).toBe(true);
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
      explicitAnchor.type = "password";
      document.body.appendChild(explicitAnchor);
      mockRect(explicitAnchor, 500, 500, 250, 40);

      render(<ChangePasswordOverlay />);
      act(() => {
        overlayManager.open("changePassword", {
          props: { entries: [], anchor: explicitAnchor }
        });
      });

      const dialog = document.querySelector("[data-vk-change-password]") as HTMLElement;
      expect(dialog).not.toBeNull();


      expect(Number(dialog.style.top.replace("px", ""))).toBe(548);
      expect(dialog.style.right).toBe("");

      explicitAnchor.remove();
      v2Anchor.remove();
    });

    it("falls back to the v2 anchor store when spec.anchor is null", () => {
      const v2Anchor = document.createElement("input");
      v2Anchor.type = "password";
      document.body.appendChild(v2Anchor);
      mockRect(v2Anchor, 200, 200, 200, 30);
      setActiveAnchor(v2Anchor);

      render(<ChangePasswordOverlay />);
      act(() => {
        overlayManager.open("changePassword", {
          props: { entries: [], anchor: null }
        });
      });

      const dialog = document.querySelector("[data-vk-change-password]") as HTMLElement;
      expect(dialog).not.toBeNull();

      expect(dialog.style.top).toBe("238px");
      expect(dialog.style.right).toBe("");

      v2Anchor.remove();
    });

    it("pins the overlay to the top-right edge when neither spec.anchor nor v2 store has an anchor", () => {
      setActiveAnchor(null);
      render(<ChangePasswordOverlay />);
      act(() => {
        overlayManager.open("changePassword", {
          props: { entries: [], anchor: null }
        });
      });
      const dialog = document.querySelector("[data-vk-change-password]") as HTMLElement;
      expect(dialog).not.toBeNull();



      expect(dialog.style.top).toBe("16px");
      expect(dialog.style.right).toBe("16px");
      expect(dialog.style.left).toBe("");
      expect(dialog.style.transform).toBe("");
    });
  });
});