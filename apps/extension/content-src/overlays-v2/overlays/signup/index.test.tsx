



import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, act, cleanup, fireEvent } from "@testing-library/react";
import { overlayManager } from "../../core/OverlayManager";
import { setActiveAnchor } from "../../core/useAnchor";
import { setupDOM } from "../../../../tests/helpers/dom-mock";

const createAliasAndFill = vi.fn<(pageUrl: string, siteName: string | null) => Promise<any>>();



vi.mock("../../../overlay-actions", () => ({
  generateAndFillPassword: vi.fn(() => "mocked-password-20chars"),
  createAliasAndFill: (...args: unknown[]) => createAliasAndFill(...(args as [string, string | null]))
}));

import { SignupOverlay } from "./index";

describe("SignupOverlay", () => {
  let anchor: HTMLElement;

  beforeEach(() => {
    setupDOM();
    overlayManager.closeAll();
    anchor = document.createElement("input");
    document.body.appendChild(anchor);
    setActiveAnchor(anchor);
    createAliasAndFill.mockReset();

    createAliasAndFill.mockImplementation(() => new Promise(() => {}));
  });
  afterEach(() => {
    cleanup();
    setActiveAnchor(null);
    if (anchor.parentNode) anchor.remove();
    vi.useRealTimers();
  });

  it("renders nothing when signup is closed", () => {
    render(<SignupOverlay />);
    expect(document.querySelector("[data-vk-signup]")).toBeNull();
  });

  it("renders the title and 2 buttons when opened", () => {
    render(<SignupOverlay />);
    act(() => {
      overlayManager.open("signup", {});
    });
    const dialog = document.querySelector("[data-vk-signup]") as HTMLElement;
    expect(dialog).not.toBeNull();
    expect(dialog.textContent).toContain("Sign up");
    expect(dialog.textContent).toContain("Generate password");
    expect(dialog.textContent).toMatch(/Create alias/);
  });

  it("closes on X click", () => {
    render(<SignupOverlay />);
    act(() => {
      overlayManager.open("signup", {});
    });
    const closeBtn = document.querySelector(
      "[data-vk-signup-close]"
    ) as HTMLButtonElement;
    expect(closeBtn).not.toBeNull();
    act(() => {
      closeBtn.click();
    });
    expect(overlayManager.isOpen("signup")).toBe(false);
  });

  it("closes when generate is clicked", async () => {
    render(<SignupOverlay />);
    act(() => {
      overlayManager.open("signup", {});
    });
    const genBtn = document.querySelector(
      "[data-vk-signup-generate]"
    ) as HTMLButtonElement;
    expect(genBtn).not.toBeNull();
    await act(async () => {
      genBtn.click();
      await new Promise((r) => setTimeout(r, 20));
    });
    expect(overlayManager.isOpen("signup")).toBe(false);
  });

  it("disables both buttons while a request is in-flight", async () => {
    render(<SignupOverlay />);
    act(() => {
      overlayManager.open("signup", {});
    });
    const aliasBtn = document.querySelector(
      "[data-vk-signup-alias]"
    ) as HTMLButtonElement;
    expect(aliasBtn).not.toBeNull();
    await act(async () => {
      aliasBtn.click();
    });

    const genBtn = document.querySelector(
      "[data-vk-signup-generate]"
    ) as HTMLButtonElement;
    expect(genBtn).not.toBeNull();
    expect(genBtn.disabled).toBe(true);
  });

  describe("alias error display", () => {
    it("shows a clean premium error (no button label concatenation)", async () => {
      createAliasAndFill.mockResolvedValueOnce({
        ok: false,
        isPremiumError: true,
        error: "L'alias email necessite Premium."
      });
      render(<SignupOverlay />);
      act(() => {
        overlayManager.open("signup", {});
      });
      const aliasBtn = document.querySelector(
        "[data-vk-signup-alias]"
      ) as HTMLButtonElement;
      await act(async () => {
        fireEvent.click(aliasBtn);
      });


      expect(aliasBtn.textContent).not.toMatch(/Create alias.*Premium required/);
      expect(aliasBtn.textContent).toMatch(/Premium/);
    });

    it("shows the locked-extension error when the API returns the lock message", async () => {
      createAliasAndFill.mockResolvedValueOnce({
        ok: false,
        error: "Deverrouillez l'extension pour creer un alias."
      });
      render(<SignupOverlay />);
      act(() => {
        overlayManager.open("signup", {});
      });
      const aliasBtn = document.querySelector(
        "[data-vk-signup-alias]"
      ) as HTMLButtonElement;
      await act(async () => {
        fireEvent.click(aliasBtn);
      });
      expect(aliasBtn.textContent).toMatch(/unlock|deverrouill/i);
    });

    it("closes and shows toast on alias success", async () => {
      createAliasAndFill.mockResolvedValueOnce({
        ok: true,
        alias: "a@vaultkeepr.xyz",
        password: "pw"
      });
      render(<SignupOverlay />);
      act(() => {
        overlayManager.open("signup", {});
      });
      const aliasBtn = document.querySelector(
        "[data-vk-signup-alias]"
      ) as HTMLButtonElement;
      await act(async () => {
        fireEvent.click(aliasBtn);
      });
      expect(overlayManager.isOpen("signup")).toBe(false);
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
        render(<SignupOverlay />);
        act(() => {
          overlayManager.open("signup", {});
        });
        const aliasBtn = document.querySelector(
          "[data-vk-signup-alias]"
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
      } finally {
        overlayManager.close("savePrompt");
        vi.useRealTimers();
      }
    });

    it("snapshots the alias as the username in pending save data", async () => {



      vi.useFakeTimers();
      try {
        createAliasAndFill.mockResolvedValueOnce({
          ok: true,
          alias: "alias-xyz@vaultkeepr.xyz",
          password: "generated-pw"
        });
        render(<SignupOverlay />);
        act(() => {
          overlayManager.open("signup", {});
        });
        const aliasBtn = document.querySelector(
          "[data-vk-signup-alias]"
        ) as HTMLButtonElement;
        await act(async () => {
          fireEvent.click(aliasBtn);
          await Promise.resolve();
        });
        const { getPendingSaveData } = await import("../../../autosave-observer");
        const pending = getPendingSaveData();
        expect(pending).not.toBeNull();
        expect(pending?.username).toBe("alias-xyz@vaultkeepr.xyz");
        expect(pending?.password).toBe("generated-pw");
      } finally {
        vi.useRealTimers();
      }
    });

    it("shows the 'Add your license key' CTA when the API needsLicenseKey (wallet-mismatch)", async () => {




      createAliasAndFill.mockResolvedValueOnce({
        ok: false,
        isPremiumError: true,
        needsLicenseKey: true,
        error: "Premium requis. Si vous vous etes abonne avec un autre wallet, ajoutez votre cle."
      });
      render(<SignupOverlay />);
      act(() => {
        overlayManager.open("signup", {});
      });
      const aliasBtn = document.querySelector(
        "[data-vk-signup-alias]"
      ) as HTMLButtonElement;
      await act(async () => {
        fireEvent.click(aliasBtn);
      });
      const cta = document.querySelector(
        "[data-vk-signup-license-key-cta]"
      ) as HTMLButtonElement;
      expect(cta).not.toBeNull();

      expect(cta.textContent).toMatch(/licen[cs]e key|cl[ée] de licence/i);
    });

    it("hides the 'Add your license key' CTA for generic premium errors without needsLicenseKey", async () => {



      createAliasAndFill.mockResolvedValueOnce({
        ok: false,
        isPremiumError: true,
        error: "Premium requis pour creer des alias email."
      });
      render(<SignupOverlay />);
      act(() => {
        overlayManager.open("signup", {});
      });
      const aliasBtn = document.querySelector(
        "[data-vk-signup-alias]"
      ) as HTMLButtonElement;
      await act(async () => {
        fireEvent.click(aliasBtn);
      });
      const cta = document.querySelector("[data-vk-signup-license-key-cta]");
      expect(cta).toBeNull();
    });
  });
});