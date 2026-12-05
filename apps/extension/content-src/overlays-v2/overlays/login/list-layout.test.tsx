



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


const LONG_LIST = [
  { id: "1", url: "https://github.com", username: "0xJust1" },
  { id: "2", url: "https://github.com", username: "contact@revealio.tech" },
  { id: "3", url: "https://github.com", username: "splitpay@ottech" },
  { id: "4", url: "https://github.com", username: "0xJust1" },
  { id: "5", url: "https://github.com", username: "support@vaultkeepr.xyz" },
  { id: "6", url: "https://github.com", username: "splitpay@ottech" },
  { id: "7", url: "https://github.com", username: "hello@splitpay.tech" },
  { id: "8", url: "https://github.com", username: "Revealio" },
  { id: "9", url: "https://github.com", username: "0xJust1" },
  { id: "10", url: "https://github.com", username: "contact@contractorg.org" },
  { id: "11", url: "https://github.com", username: "Justin" },
  { id: "12", url: "https://github.com", username: "archive@vaultkeepr.xyz" }
];

describe("LoginOverlay : liste longue", () => {
  let anchor: HTMLElement;
  beforeEach(() => {
    setupDOM();
    overlayManager.closeAll();
    anchor = document.createElement("input");
    document.body.appendChild(anchor);
    setActiveAnchor(anchor);
    findLoginPairForAnchor.mockReset();
  });
  afterEach(() => {
    cleanup();
    setActiveAnchor(null);
    anchor.remove();
  });
  function openLongList() {
    render(<LoginOverlay />);
    act(() => {
      overlayManager.open("login", { props: { entries: LONG_LIST } });
    });
  }

  it("chaque ligne garde sa hauteur naturelle dans une liste longue", () => {
    openLongList();
    const rows = Array.from(document.querySelectorAll("[data-vk-login-entry]")) as HTMLElement[];
    expect(rows.length).toBeGreaterThan(8);
    for (const row of rows) {
      expect(row.style.flexShrink).toBe("0");
    }
  });

  it("le champ de recherche ne se compresse pas", () => {
    openLongList();
    const search = document.querySelector("[data-vk-login-search]") as HTMLElement;
    expect(search).not.toBeNull();
    expect(search.style.flexShrink).toBe("0");
  });
});
