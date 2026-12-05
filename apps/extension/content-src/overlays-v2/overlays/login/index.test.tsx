



import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, act, cleanup, fireEvent } from "@testing-library/react";
import { overlayManager } from "../../core/OverlayManager";
import { setActiveAnchor } from "../../core/useAnchor";
import { setupDOM } from "../../../../tests/helpers/dom-mock";

const findLoginPairForAnchor = vi.fn();
const collectCredentials = vi.fn<(...args: unknown[]) => null>(() => null);
const fillForm = vi.fn<(...args: unknown[]) => boolean | Promise<boolean>>(() => true);
const simulateUserFill = vi.fn();
const requestFillInIframe = vi.fn<(...args: unknown[]) => Promise<boolean>>(() => Promise.resolve(true));
const generateAndFillPassword = vi.fn();
type AliasResult = {
  ok: boolean;
  alias?: string;
  password?: string;
  error?: string;
  isPremiumError?: boolean;
  needsLicenseKey?: boolean;
};
const createAliasAndFill = vi.fn<(...args: unknown[]) => Promise<AliasResult>>(() =>
Promise.resolve({ ok: true, alias: "test@vaultkeepr.xyz", password: "mocked" })
);

vi.mock("../../../fill-handler", () => ({
  fillForm: (...args: unknown[]) => fillForm(...args),
  simulateUserFill: (...args: unknown[]) => simulateUserFill(...args)
}));

vi.mock("../../../login-detect", () => ({
  findLoginPairForAnchor: (...args: unknown[]) => findLoginPairForAnchor(...args),
  collectCredentials: (...args: unknown[]) => collectCredentials(...args)
}));

vi.mock("../../../iframe-messenger", () => ({
  requestFillInIframe: (...args: unknown[]) => requestFillInIframe(...args)
}));

vi.mock("../../../overlay-actions", () => ({
  generateAndFillPassword: (...args: unknown[]) => generateAndFillPassword(...args),
  createAliasAndFill: (...args: unknown[]) => createAliasAndFill(...args)
}));

import { LoginOverlay } from "./index";

describe("LoginOverlay", () => {
  let anchor: HTMLElement;
  let userField: HTMLInputElement;
  let pwField: HTMLInputElement;

  beforeEach(() => {
    setupDOM();
    overlayManager.closeAll();
    anchor = document.createElement("input");
    document.body.appendChild(anchor);
    setActiveAnchor(anchor);
    userField = document.createElement("input");
    userField.type = "email";
    userField.name = "email";
    userField.autocomplete = "email";
    document.body.appendChild(userField);
    pwField = document.createElement("input");
    pwField.type = "password";
    document.body.appendChild(pwField);
    fillForm.mockClear();
    fillForm.mockReturnValue(true);
    simulateUserFill.mockClear();
    requestFillInIframe.mockClear();
    generateAndFillPassword.mockClear();
    createAliasAndFill.mockClear();
    findLoginPairForAnchor.mockReset();
  });
  afterEach(() => {
    cleanup();
    setActiveAnchor(null);
    anchor.remove();
    userField.remove();
    pwField.remove();
    vi.useRealTimers();
  });

  it("renders nothing when login is closed", () => {
    render(<LoginOverlay />);
    expect(document.querySelector("[data-vk-login]")).toBeNull();
  });

  it("renders the title and entries when opened", () => {
    render(<LoginOverlay />);
    act(() => {
      overlayManager.open("login", {
        props: {
          entries: [
          { id: "1", url: "https://x.com", username: "alice@example.com" },
          { id: "2", url: "https://x.com", username: "bob@example.com" }]

        }
      });
    });
    const dialog = document.querySelector("[data-vk-login]") as HTMLElement;
    expect(dialog).not.toBeNull();
    expect(dialog.textContent).toContain("Sign in");
    const entryBtns = document.querySelectorAll("[data-vk-login-entry]");
    expect(entryBtns.length).toBe(2);
  });

  it("shows the empty state when no entries match", () => {
    render(<LoginOverlay />);
    act(() => {
      overlayManager.open("login", { props: { entries: [] } });
    });
    const empty = document.querySelector("[data-vk-login-empty]") as HTMLElement;
    expect(empty).not.toBeNull();
    expect(empty.textContent).toContain("No matching");
  });

  it("calls fillForm on entry click and closes", async () => {
    render(<LoginOverlay />);
    act(() => {
      overlayManager.open("login", {
        props: { entries: [{ id: "1", url: "https://x.com", username: "alice", password: "pw" }] }
      });
    });
    findLoginPairForAnchor.mockReturnValue({ usernameInput: userField, passwordInput: pwField });
    const entryBtn = document.querySelector("[data-vk-login-entry]") as HTMLButtonElement;
    await act(async () => {
      fireEvent.click(entryBtn);
    });


    expect(fillForm).toHaveBeenCalledWith({
      username: "alice",
      password: "pw",
      entryUrl: "https://x.com",
      anchor
    });
    expect(overlayManager.isOpen("login")).toBe(false);
  });

  it("captures the explicit action anchor while fill is pending", async () => {
    let resolve!: (ok: boolean) => void;
    fillForm.mockReturnValueOnce(new Promise<boolean>((done) => { resolve = done; }));
    render(<LoginOverlay />);
    act(() => overlayManager.open("login", {
      props: { anchor: pwField, entries: [{ id: "1", url: "https://x.com", username: "alice", password: "pw" }] }
    }));
    await act(async () => fireEvent.click(document.querySelector("[data-vk-login-entry]")!));
    await vi.waitFor(() => expect(fillForm).toHaveBeenCalledTimes(1));
    act(() => setActiveAnchor(userField));
    expect(fillForm).toHaveBeenCalledWith({ username: "alice", password: "pw", entryUrl: "https://x.com", anchor: pwField });
    await act(async () => resolve(true));
    expect(overlayManager.isOpen("toast")).toBe(true);
  });

  it("a stale fill completion cannot close or toast over a newer login picker", async () => {
    let resolve!: (ok: boolean) => void;
    fillForm.mockReturnValueOnce(new Promise<boolean>((done) => { resolve = done; }));
    render(<LoginOverlay />);
    act(() => overlayManager.open("login", {
      props: { anchor, entries: [{ id: "1", url: "https://x.com", username: "alice", password: "pw" }] }
    }));
    await act(async () => fireEvent.click(document.querySelector("[data-vk-login-entry]")!));
    await vi.waitFor(() => expect(fillForm).toHaveBeenCalledTimes(1));
    act(() => overlayManager.open("login", { props: { anchor: userField, entries: [{ id: "2", url: "https://x.com", username: "bob", password: "pw" }] } }));
    expect(document.querySelector("[data-vk-login-entry]")?.getAttribute("aria-busy")).not.toBe("true");
    const newest = overlayManager.get("login");
    await act(async () => resolve(true));
    expect(overlayManager.get("login")).toBe(newest);
    expect(overlayManager.isOpen("toast")).toBe(false);
  });

  it.each([true, false])("owned fill focus/input signals do not dismiss before completion (success=%s)", async (success) => {
    const form = document.createElement("form");
    document.body.append(form);
    form.append(userField, pwField);
    let resolve!: (ok: boolean) => void;
    const completion = new Promise<boolean>((done) => { resolve = done; });
    fillForm.mockImplementationOnce(() => {
      userField.focus();
      pwField.dispatchEvent(new Event("input", { bubbles: true }));
      return completion;
    });
    render(<LoginOverlay />);
    act(() => overlayManager.open("login", {
      props: { anchor: pwField, entries: [{ id: "1", url: "https://x.com", username: "alice", password: "pw" }] }
    }));
    const clock = vi.spyOn(Date, "now").mockReturnValue(Date.now() + 1_000);
    try {
      await act(async () => fireEvent.click(document.querySelector("[data-vk-login-entry]")!));
      await vi.waitFor(() => expect(fillForm).toHaveBeenCalledTimes(1));
      expect(overlayManager.isOpen("login")).toBe(true);
      expect(overlayManager.isOpen("toast")).toBe(false);
      await act(async () => resolve(success));
      expect(overlayManager.isOpen("toast")).toBe(success);
      expect(overlayManager.isOpen("login")).toBe(!success);
    } finally {
      clock.mockRestore();
      form.remove();
    }
  });

  it.each(["Escape", "outside"])("a pending fill remains dismissible by %s", async (dismissal) => {
    let resolve!: (ok: boolean) => void;
    fillForm.mockReturnValueOnce(new Promise<boolean>((done) => { resolve = done; }));
    render(<LoginOverlay />);
    act(() => overlayManager.open("login", {
      props: { anchor, entries: [{ id: "1", url: "https://x.com", username: "alice", password: "pw" }] }
    }));
    await act(async () => fireEvent.click(document.querySelector("[data-vk-login-entry]")!));
    await vi.waitFor(() => expect(fillForm).toHaveBeenCalledTimes(1));
    act(() => {
      if (dismissal === "Escape") document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      else document.body.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    });
    expect(overlayManager.isOpen("login")).toBe(false);
    await act(async () => resolve(true));
    expect(overlayManager.isOpen("toast")).toBe(false);
  });

  it("marks fresh entries (just created) with data-vk-fresh", () => {
    render(<LoginOverlay />);
    act(() => {
      overlayManager.open("login", {
        props: { entries: [{ id: "1", url: "https://x.com", username: "newone", fresh: true }] }
      });
    });
    const entryBtn = document.querySelector("[data-vk-login-entry]") as HTMLElement;
    expect(entryBtn.getAttribute("data-vk-fresh")).toBe("1");
  });

  it("calls generateAndFillPassword on Generate click and closes", async () => {
    render(<LoginOverlay />);
    act(() => {
      overlayManager.open("login", { props: { entries: [] } });
    });
    const genBtn = document.querySelector("[data-vk-login-generate]") as HTMLButtonElement;
    await act(async () => {
      fireEvent.click(genBtn);
    });



    expect(overlayManager.isOpen("generate")).toBe(true);
    expect(overlayManager.isOpen("login")).toBe(false);
  });

  it("closes on X click", () => {
    render(<LoginOverlay />);
    act(() => {
      overlayManager.open("login", { props: { entries: [] } });
    });
    const closeBtn = document.querySelector("[data-vk-login-close]") as HTMLButtonElement;
    act(() => {
      closeBtn.click();
    });
    expect(overlayManager.isOpen("login")).toBe(false);
  });

  describe("alias error display", () => {
    it("shows premium error in the button when isPremiumError is set", async () => {
      createAliasAndFill.mockResolvedValueOnce({
        ok: false,
        isPremiumError: true,
        error: "L'alias email necessite Premium."
      });
      render(<LoginOverlay />);
      act(() => {
        overlayManager.open("login", { props: { entries: [] } });
      });
      const aliasBtn = document.querySelector(
        "[data-vk-login-alias]"
      ) as HTMLButtonElement;
      await act(async () => {
        fireEvent.click(aliasBtn);
      });
      expect(aliasBtn.getAttribute("data-vk-login-alias-error")).toBe("1");
      expect(aliasBtn.textContent).toContain("Premium");

      expect(overlayManager.isOpen("login")).toBe(true);
    });

    it("shows locked error in the button when alias API returns the lock message", async () => {
      createAliasAndFill.mockResolvedValueOnce({
        ok: false,
        error: "Deverrouillez l'extension pour creer un alias."
      });
      render(<LoginOverlay />);
      act(() => {
        overlayManager.open("login", { props: { entries: [] } });
      });
      const aliasBtn = document.querySelector(
        "[data-vk-login-alias]"
      ) as HTMLButtonElement;
      await act(async () => {
        fireEvent.click(aliasBtn);
      });
      expect(aliasBtn.getAttribute("data-vk-login-alias-error")).toBe("1");
      expect(aliasBtn.textContent).toMatch(/unlock|deverrouill/i);
      expect(overlayManager.isOpen("login")).toBe(true);
    });

    it("shows short server error in the button when API returns one", async () => {
      createAliasAndFill.mockResolvedValueOnce({
        ok: false,
        error: "Rate limited"
      });
      render(<LoginOverlay />);
      act(() => {
        overlayManager.open("login", { props: { entries: [] } });
      });
      const aliasBtn = document.querySelector(
        "[data-vk-login-alias]"
      ) as HTMLButtonElement;
      await act(async () => {
        fireEvent.click(aliasBtn);
      });
      expect(aliasBtn.getAttribute("data-vk-login-alias-error")).toBe("1");
      expect(aliasBtn.textContent).toContain("Rate limited");
      expect(overlayManager.isOpen("login")).toBe(true);
    });

    it("shows generic error in the button when API fails without a message", async () => {
      createAliasAndFill.mockResolvedValueOnce({ ok: false });
      render(<LoginOverlay />);
      act(() => {
        overlayManager.open("login", { props: { entries: [] } });
      });
      const aliasBtn = document.querySelector(
        "[data-vk-login-alias]"
      ) as HTMLButtonElement;
      await act(async () => {
        fireEvent.click(aliasBtn);
      });
      expect(aliasBtn.getAttribute("data-vk-login-alias-error")).toBe("1");

      expect(aliasBtn.textContent).toMatch(/failed|alias/i);
      expect(overlayManager.isOpen("login")).toBe(true);
    });

    it("shows generic error when createAliasAndFill throws", async () => {
      createAliasAndFill.mockRejectedValueOnce(new Error("network down"));
      render(<LoginOverlay />);
      act(() => {
        overlayManager.open("login", { props: { entries: [] } });
      });
      const aliasBtn = document.querySelector(
        "[data-vk-login-alias]"
      ) as HTMLButtonElement;
      await act(async () => {
        fireEvent.click(aliasBtn);
      });
      expect(aliasBtn.getAttribute("data-vk-login-alias-error")).toBe("1");
      expect(overlayManager.isOpen("login")).toBe(true);
    });

    it("closes the overlay on alias success", async () => {
      createAliasAndFill.mockResolvedValueOnce({
        ok: true,
        alias: "a@vaultkeepr.xyz",
        password: "pw"
      });
      render(<LoginOverlay />);
      act(() => {
        overlayManager.open("login", { props: { entries: [] } });
      });
      const aliasBtn = document.querySelector(
        "[data-vk-login-alias]"
      ) as HTMLButtonElement;
      await act(async () => {
        fireEvent.click(aliasBtn);
      });
      expect(overlayManager.isOpen("login")).toBe(false);
      expect(overlayManager.isOpen("toast")).toBe(true);
    });

    it("opens the save prompt 2s after alias success with the alias as username", async () => {





      vi.useFakeTimers();
      try {
        createAliasAndFill.mockResolvedValueOnce({
          ok: true,
          alias: "alias-xyz@vaultkeepr.xyz",
          password: "generated-pw-20-chars"
        });
        render(<LoginOverlay />);
        act(() => {
          overlayManager.open("login", { props: { entries: [] } });
        });
        const aliasBtn = document.querySelector(
          "[data-vk-login-alias]"
        ) as HTMLButtonElement;
        await act(async () => {
          fireEvent.click(aliasBtn);
          await Promise.resolve();
        });
        expect(overlayManager.isOpen("savePrompt")).toBe(false);
        await act(async () => {
          vi.advanceTimersByTime(2000);
          await Promise.resolve();
          await Promise.resolve();
        });
        expect(overlayManager.isOpen("savePrompt")).toBe(true);
        const { getPendingSaveData } = await import("../../../autosave-observer");
        const pending = getPendingSaveData();
        expect(pending?.username).toBe("alias-xyz@vaultkeepr.xyz");
        expect(pending?.password).toBe("generated-pw-20-chars");
      } finally {
        overlayManager.close("savePrompt");
        vi.useRealTimers();
      }
    });

    it("clears the previous error on the next alias click", async () => {
      createAliasAndFill.mockResolvedValueOnce({
        ok: false,
        isPremiumError: true
      });
      render(<LoginOverlay />);
      act(() => {
        overlayManager.open("login", { props: { entries: [] } });
      });
      const aliasBtn = document.querySelector(
        "[data-vk-login-alias]"
      ) as HTMLButtonElement;
      await act(async () => {
        fireEvent.click(aliasBtn);
      });
      expect(aliasBtn.getAttribute("data-vk-login-alias-error")).toBe("1");

      createAliasAndFill.mockResolvedValueOnce({
        ok: true,
        alias: "a@vaultkeepr.xyz",
        password: "pw"
      });
      await act(async () => {
        fireEvent.click(aliasBtn);
      });


      expect(overlayManager.isOpen("login")).toBe(false);
    });

    it("shows the 'Add your license key' CTA when needsLicenseKey is set (wallet-mismatch)", async () => {
      createAliasAndFill.mockResolvedValueOnce({
        ok: false,
        isPremiumError: true,
        needsLicenseKey: true,
        error: "Premium requis. Ajoutez votre cle de licence."
      });
      render(<LoginOverlay />);
      act(() => {
        overlayManager.open("login", { props: { entries: [] } });
      });
      const aliasBtn = document.querySelector(
        "[data-vk-login-alias]"
      ) as HTMLButtonElement;
      await act(async () => {
        fireEvent.click(aliasBtn);
      });
      const cta = document.querySelector(
        "[data-vk-login-license-key-cta]"
      ) as HTMLButtonElement;
      expect(cta).not.toBeNull();
      expect(cta.textContent).toMatch(/licen[cs]e key|cl[ée] de licence/i);
    });

    it("hides the license-key CTA when the error is a generic premium error", async () => {
      createAliasAndFill.mockResolvedValueOnce({
        ok: false,
        isPremiumError: true,
        error: "Premium requis pour creer des alias email."
      });
      render(<LoginOverlay />);
      act(() => {
        overlayManager.open("login", { props: { entries: [] } });
      });
      const aliasBtn = document.querySelector(
        "[data-vk-login-alias]"
      ) as HTMLButtonElement;
      await act(async () => {
        fireEvent.click(aliasBtn);
      });
      const cta = document.querySelector("[data-vk-login-license-key-cta]");
      expect(cta).toBeNull();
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
      explicitAnchor.type = "email";
      document.body.appendChild(explicitAnchor);
      mockRect(explicitAnchor, 500, 500, 250, 40);

      render(<LoginOverlay />);
      act(() => {
        overlayManager.open("login", {
          props: { entries: [], anchor: explicitAnchor }
        });
      });

      const dialog = document.querySelector("[data-vk-login]") as HTMLElement;
      expect(dialog).not.toBeNull();
      const styleTop = (dialog.style.top || "").replace("px", "");
      const styleLeft = (dialog.style.left || "").replace("px", "");




      expect(Number(styleTop)).toBe(548);
      expect(Number(styleLeft)).toBe(500);


      expect(dialog.style.right).toBe("");

      explicitAnchor.remove();
      v2Anchor.remove();
    });

    it("falls back to the v2 anchor store when spec.anchor is null", () => {
      const v2Anchor = document.createElement("input");
      v2Anchor.type = "email";
      document.body.appendChild(v2Anchor);
      mockRect(v2Anchor, 200, 200, 200, 30);
      setActiveAnchor(v2Anchor);

      render(<LoginOverlay />);
      act(() => {

        overlayManager.open("login", { props: { entries: [], anchor: null } });
      });

      const dialog = document.querySelector("[data-vk-login]") as HTMLElement;
      expect(dialog).not.toBeNull();

      expect(dialog.style.top).toBe("238px");
      expect(dialog.style.right).toBe("");

      v2Anchor.remove();
    });

    it("pins the overlay to the top-right edge when neither spec.anchor nor v2 store has an anchor", () => {







      setActiveAnchor(null);
      render(<LoginOverlay />);
      act(() => {
        overlayManager.open("login", { props: { entries: [], anchor: null } });
      });
      const dialog = document.querySelector("[data-vk-login]") as HTMLElement;
      expect(dialog).not.toBeNull();
      expect(dialog.style.top).toBe("16px");
      expect(dialog.style.right).toBe("16px");
      expect(dialog.style.left).toBe("");
      expect(dialog.style.transform).toBe("");
    });

    it("prioritizes the spec.anchor even if the v2 store is set AFTER the overlay mounts", async () => {




      const explicitAnchor = document.createElement("input");
      explicitAnchor.type = "email";
      document.body.appendChild(explicitAnchor);
      mockRect(explicitAnchor, 300, 300, 220, 36);


      setActiveAnchor(null);

      render(<LoginOverlay />);
      act(() => {
        overlayManager.open("login", {
          props: { entries: [], anchor: explicitAnchor }
        });
      });



      const lateV2 = document.createElement("input");
      lateV2.type = "text";
      document.body.appendChild(lateV2);
      mockRect(lateV2, 50, 50, 200, 30);
      act(() => {
        setActiveAnchor(lateV2);
      });

      const dialog = document.querySelector("[data-vk-login]") as HTMLElement;

      expect(dialog.style.top).toBe("344px");
      expect(dialog.style.right).toBe("");

      explicitAnchor.remove();
      lateV2.remove();
    });
  });



















  describe("click on entry — fill happens even with partial/missing pair", () => {
    it("calls fillForm when findLoginPairForAnchor returns a partial pair (only password)", async () => {


      findLoginPairForAnchor.mockReturnValue({ usernameInput: null, passwordInput: pwField });
      fillForm.mockReturnValue(true);

      render(<LoginOverlay />);
      act(() => {
        overlayManager.open("login", {
          props: {
            entries: [{ id: "1", url: "https://x.com", username: "alice", password: "pw" }]
          }
        });
      });
      const entryBtn = document.querySelector("[data-vk-login-entry]") as HTMLButtonElement;
      await act(async () => {
        fireEvent.click(entryBtn);
      });


      expect(fillForm).toHaveBeenCalledWith({ username: "alice", password: "pw", entryUrl: "https://x.com", anchor });
      expect(overlayManager.isOpen("login")).toBe(false);
    });

    it("calls fillForm when findLoginPairForAnchor returns null (no pair on page)", async () => {



      findLoginPairForAnchor.mockReturnValue(null);
      fillForm.mockReturnValue(true);

      render(<LoginOverlay />);
      act(() => {
        overlayManager.open("login", {
          props: {
            entries: [{ id: "1", url: "https://x.com", username: "alice", password: "pw" }]
          }
        });
      });
      const entryBtn = document.querySelector("[data-vk-login-entry]") as HTMLButtonElement;
      await act(async () => {
        fireEvent.click(entryBtn);
      });
      expect(fillForm).toHaveBeenCalledWith({ username: "alice", password: "pw", entryUrl: "https://x.com", anchor });
      expect(overlayManager.isOpen("login")).toBe(false);
    });

    it("does not bypass a rejected password fill with simulateUserFill", async () => {





      findLoginPairForAnchor.mockReturnValue(null);
      fillForm.mockReturnValue(false);

      setActiveAnchor(pwField);
      anchor.remove();
      anchor = pwField;

      render(<LoginOverlay />);
      act(() => {
        overlayManager.open("login", {
          props: {
            entries: [{ id: "1", url: "https://x.com", username: "alice", password: "the-pw" }]
          }
        });
      });
      const entryBtn = document.querySelector("[data-vk-login-entry]") as HTMLButtonElement;
      await act(async () => {
        fireEvent.click(entryBtn);
      });
      expect(fillForm).toHaveBeenCalledWith({ username: "alice", password: "the-pw", entryUrl: "https://x.com", anchor: pwField });

      expect(simulateUserFill).not.toHaveBeenCalled();
      expect(overlayManager.isOpen("toast")).toBe(false);
      expect(overlayManager.isOpen("login")).toBe(true);
    });

    it("does not bypass a rejected username fill with simulateUserFill", async () => {
      findLoginPairForAnchor.mockReturnValue(null);
      fillForm.mockReturnValue(false);


      const emailField = document.createElement("input");
      emailField.type = "email";
      document.body.appendChild(emailField);
      setActiveAnchor(emailField);

      render(<LoginOverlay />);
      act(() => {
        overlayManager.open("login", {
          props: {
            entries: [{ id: "1", url: "https://x.com", username: "alice@x.com", password: "the-pw" }]
          }
        });
      });
      const entryBtn = document.querySelector("[data-vk-login-entry]") as HTMLButtonElement;
      await act(async () => {
        fireEvent.click(entryBtn);
      });
      expect(simulateUserFill).not.toHaveBeenCalled();
      expect(overlayManager.isOpen("toast")).toBe(false);
      emailField.remove();
    });
  });







  describe("click on entry — iframe routing when sourceFrameId is set", () => {
    it("keeps the picker busy until the child frame acknowledges success", async () => {
      let resolve!: (ok: boolean) => void;
      requestFillInIframe.mockReturnValueOnce(new Promise<boolean>((done) => { resolve = done; }));
      render(<LoginOverlay />);
      act(() => overlayManager.open("login", {
        props: { anchor, sourceFrameId: 42, entries: [{ id: "1", url: "https://x.com", username: "alice", password: "pw" }] }
      }));
      await act(async () => fireEvent.click(document.querySelector("[data-vk-login-entry]")!));
      await vi.waitFor(() => expect(requestFillInIframe).toHaveBeenCalledTimes(1));
      expect(overlayManager.isOpen("login")).toBe(true);
      expect(overlayManager.isOpen("toast")).toBe(false);
      expect(document.querySelector("[data-vk-login-entry]")?.getAttribute("aria-busy")).toBe("true");
      await act(async () => resolve(true));
      expect(overlayManager.isOpen("login")).toBe(false);
      expect(overlayManager.isOpen("toast")).toBe(true);
    });

    it("does not report iframe failure as success or attempt local fallback", async () => {
      requestFillInIframe.mockResolvedValueOnce(false);
      render(<LoginOverlay />);
      act(() => overlayManager.open("login", {
        props: { anchor, sourceFrameId: 42, entries: [{ id: "1", url: "https://x.com", username: "alice", password: "pw" }] }
      }));
      await act(async () => fireEvent.click(document.querySelector("[data-vk-login-entry]")!));
      expect(overlayManager.isOpen("toast")).toBe(false);
      expect(overlayManager.isOpen("login")).toBe(true);
      expect(fillForm).not.toHaveBeenCalled();
      expect(simulateUserFill).not.toHaveBeenCalled();
    });

    it("calls requestFillInIframe with the sourceFrameId and the entry credentials", async () => {
      render(<LoginOverlay />);
      act(() => {
        overlayManager.open("login", {
          props: {
            entries: [{ id: "1", url: "https://x.com", username: "alice", password: "pw" }],
            sourceFrameId: 42
          }
        });
      });
      const entryBtn = document.querySelector("[data-vk-login-entry]") as HTMLButtonElement;
      await act(async () => {
        fireEvent.click(entryBtn);
      });


      expect(requestFillInIframe).toHaveBeenCalledWith(42, "alice", "pw", "https://x.com");



      expect(fillForm).not.toHaveBeenCalled();
      expect(overlayManager.isOpen("login")).toBe(false);
    });

    it("does not call requestFillInIframe when sourceFrameId is null (top-frame login)", async () => {
      fillForm.mockReturnValue(true);
      render(<LoginOverlay />);
      act(() => {
        overlayManager.open("login", {
          props: {
            entries: [{ id: "1", url: "https://x.com", username: "alice", password: "pw" }],
            sourceFrameId: null
          }
        });
      });
      const entryBtn = document.querySelector("[data-vk-login-entry]") as HTMLButtonElement;
      await act(async () => {
        fireEvent.click(entryBtn);
      });
      expect(requestFillInIframe).not.toHaveBeenCalled();
      expect(fillForm).toHaveBeenCalledWith({ username: "alice", password: "pw", entryUrl: "https://x.com", anchor });
    });
  });










  describe("dismiss behavior (ProtonPass-like)", () => {
    it("auto-closes after 8s of inactivity", () => {
      vi.useFakeTimers();
      try {
        render(<LoginOverlay />);
        act(() => {
          overlayManager.open("login", {
            props: {
              entries: [{ id: "1", url: "https://x.com", username: "alice", password: "pw" }],
              anchor
            }
          });
        });
        expect(overlayManager.isOpen("login")).toBe(true);
        act(() => {
          vi.advanceTimersByTime(7999);
        });
        expect(overlayManager.isOpen("login")).toBe(true);
        act(() => {
          vi.advanceTimersByTime(2);
        });
        expect(overlayManager.isOpen("login")).toBe(false);
      } finally {
        vi.useRealTimers();
      }
    });

    it("closes on window scroll (rAF-throttled)", () => {
      vi.useFakeTimers();
      try {
        render(<LoginOverlay />);
        act(() => {
          overlayManager.open("login", {
            props: { entries: [], anchor }
          });
        });





        const anchorRect = vi.
        spyOn(anchor, "getBoundingClientRect").
        mockReturnValue({ top: -500, bottom: -400, left: 0, right: 100, width: 100, height: 10, x: 0, y: -500, toJSON: () => ({}) } as DOMRect);
        act(() => {
          window.dispatchEvent(new Event("scroll"));
        });

        act(() => {
          vi.advanceTimersByTime(50);
        });
        expect(overlayManager.isOpen("login")).toBe(false);
        anchorRect.mockRestore();
      } finally {
        vi.useRealTimers();
      }
    });

    it("closes on wheel event (mouse wheel / trackpad)", () => {






      render(<LoginOverlay />);
      act(() => {
        overlayManager.open("login", {
          props: { entries: [], anchor }
        });
      });
      const outside = document.createElement("div");
      document.body.appendChild(outside);
      act(() => {
        outside.dispatchEvent(new WheelEvent("wheel", { bubbles: true, deltaY: 100 }));
      });
      expect(overlayManager.isOpen("login")).toBe(false);
      outside.remove();
    });

    it("does NOT close on wheel event inside the overlay", () => {
      render(<LoginOverlay />);
      act(() => {
        overlayManager.open("login", {
          props: {
            entries: [{ id: "1", url: "https://x.com", username: "alice", password: "pw" }],
            anchor
          }
        });
      });
      const dialog = document.querySelector("[data-vk-login]") as HTMLElement;
      act(() => {
        dialog.dispatchEvent(new WheelEvent("wheel", { bubbles: true, deltaY: 100 }));
      });
      expect(overlayManager.isOpen("login")).toBe(true);
    });

    it("closes on outside mousedown (target outside the overlay AND the anchor)", () => {
      render(<LoginOverlay />);
      act(() => {
        overlayManager.open("login", {
          props: { entries: [], anchor }
        });
      });
      const outside = document.createElement("div");
      document.body.appendChild(outside);
      act(() => {
        outside.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
      });
      expect(overlayManager.isOpen("login")).toBe(false);
      outside.remove();
    });

    it("does NOT close on mousedown inside the overlay", () => {
      render(<LoginOverlay />);
      act(() => {
        overlayManager.open("login", {
          props: {
            entries: [{ id: "1", url: "https://x.com", username: "alice", password: "pw" }],
            anchor
          }
        });
      });
      const dialog = document.querySelector("[data-vk-login]") as HTMLElement;
      act(() => {
        dialog.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
      });
      expect(overlayManager.isOpen("login")).toBe(true);
    });

    it("does NOT close on mousedown inside the anchor", () => {
      render(<LoginOverlay />);
      act(() => {
        overlayManager.open("login", {
          props: { entries: [], anchor }
        });
      });
      act(() => {
        anchor.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
      });
      expect(overlayManager.isOpen("login")).toBe(true);
    });

    it("closes immediately on typing in the anchor (manual input, ProtonPass-like)", () => {
      vi.useFakeTimers();
      try {
        render(<LoginOverlay />);
        act(() => {
          overlayManager.open("login", {
            props: { entries: [], anchor }
          });
        });

        act(() => {
          vi.advanceTimersByTime(300);
        });
        act(() => {
          anchor.dispatchEvent(new Event("input", { bubbles: true }));
        });
        expect(overlayManager.isOpen("login")).toBe(false);
      } finally {
        vi.useRealTimers();
      }
    });

    it("does NOT close on the very first input event right after mount (race protection)", () => {
      render(<LoginOverlay />);
      act(() => {
        overlayManager.open("login", {
          props: { entries: [], anchor }
        });
      });
      act(() => {
        anchor.dispatchEvent(new Event("input", { bubbles: true }));
      });

      expect(overlayManager.isOpen("login")).toBe(true);
    });

    it("closes on Escape", () => {
      render(<LoginOverlay />);
      act(() => {
        overlayManager.open("login", {
          props: { entries: [], anchor }
        });
      });
      act(() => {
        document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      });
      expect(overlayManager.isOpen("login")).toBe(false);
    });
  });











  describe("rendered card geometry", () => {
    it.each([[360, 800], [280, 180]])("clamps the rendered 320px card and measured height in a %ix%i viewport", (vw, vh) => {
      const oldWidth = window.innerWidth;
      const oldHeight = window.innerHeight;
      Object.defineProperty(window, "innerWidth", { configurable: true, value: vw });
      Object.defineProperty(window, "innerHeight", { configurable: true, value: vh });
      const top = vh - 60;
      const rect = (left: number, y: number, width: number, height: number): DOMRect => ({
        top: y, left, width, height, bottom: y + height, right: left + width,
        x: left, y, toJSON: () => ({})
      });
      const originalRect = HTMLElement.prototype.getBoundingClientRect;
      const measure = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
        if (this.hasAttribute("data-vk-login")) {
          const width = parseFloat(this.style.width) || 320;
          const height = Math.min(300, parseFloat(this.style.maxHeight) || 300);
          return rect(0, 0, width, height);
        }
        return originalRect.call(this);
      });
      const contentHeight = vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockImplementation(function (this: HTMLElement) {
        return this.hasAttribute("data-vk-login") ? 300 : 0;
      });
      const anchorRect = vi.spyOn(anchor, "getBoundingClientRect").mockReturnValue(rect(100, top, 220, 32));
      try {
        render(<LoginOverlay />);
        act(() => overlayManager.open("login", { props: { anchor, entries: [] } }));
        const card = document.querySelector<HTMLElement>("[data-vk-login]")!;
        const width = parseFloat(card.style.width);
        const left = card.style.left ? parseFloat(card.style.left) : vw - parseFloat(card.style.right) - width;
        const y = parseFloat(card.style.top);
        const maxHeight = parseFloat(card.style.maxHeight);
        expect(left).toBeGreaterThanOrEqual(8);
        expect(left + width).toBeLessThanOrEqual(vw - 8);
        expect(y).toBeGreaterThanOrEqual(8);
        expect(maxHeight).toBeGreaterThan(0);
        expect(y + maxHeight).toBeLessThanOrEqual(vh - 8);
        expect(card.style.overflowY).toBe("auto");
        expect(parseFloat(card.style.minWidth) || 0).toBeLessThanOrEqual(width);
      } finally {
        anchorRect.mockRestore();
        contentHeight.mockRestore();
        measure.mockRestore();
        Object.defineProperty(window, "innerWidth", { configurable: true, value: oldWidth });
        Object.defineProperty(window, "innerHeight", { configurable: true, value: oldHeight });
      }
    });
  });

  describe("button overflow regression", () => {
    it("the close button has flex-shrink: 0 and a clickable hit area", () => {
      render(<LoginOverlay />);
      act(() => {
        overlayManager.open("login", {
          props: {
            entries: [{ id: "1", url: "https://x.com", username: "alice", password: "pw" }],
            anchor
          }
        });
      });
      const closeBtn = document.querySelector("[data-vk-login-close]") as HTMLElement;
      expect(closeBtn).not.toBeNull();
      expect(closeBtn.style.flexShrink).toBe("0");


      expect(closeBtn.style.padding).toBe("4px");
    });

    it("the credential entry has overflow: hidden + min-width: 0 (text truncates, doesn't overflow)", () => {
      render(<LoginOverlay />);
      act(() => {
        overlayManager.open("login", {
          props: {
            entries: [{ id: "1", url: "https://x.com", username: "a".repeat(200), password: "pw" }],
            anchor
          }
        });
      });
      const entryBtn = document.querySelector("[data-vk-login-entry]") as HTMLElement;
      expect(entryBtn).not.toBeNull();
      expect(entryBtn.style.overflow).toBe("hidden");
      expect(entryBtn.style.minWidth).toBe("0");
    });

    it("the compact action buttons (Generate, Alias) have min-width: 0 (no horizontal overflow)", () => {
      render(<LoginOverlay />);
      act(() => {
        overlayManager.open("login", {
          props: { entries: [], anchor }
        });
      });
      const genBtn = document.querySelector("[data-vk-login-generate]") as HTMLElement;
      expect(genBtn.style.minWidth).toBe("0");
      const aliasBtn = document.querySelector("[data-vk-login-alias]") as HTMLElement;
      expect(aliasBtn.style.minWidth).toBe("0");
    });
  });
});