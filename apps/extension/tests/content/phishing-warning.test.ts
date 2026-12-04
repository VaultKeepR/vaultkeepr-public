


import { describe, it, expect, vi, beforeEach } from "vitest";
import { setupDOM } from "../helpers/dom-mock";

beforeEach(() => {
  setupDOM(`<html><body></body></html>`, "https://example.com");
  vi.resetModules();
});

describe("content-src/phishing-warning.ts", () => {
  it("showPhishingWarning creates overlay with VK branding", async () => {
    const { showPhishingWarning } = await import("../../content-src/phishing-warning");
    showPhishingWarning({
      isPhishing: true,
      type: "blocklist",
      matchedDomain: "evil.com",
      legitimateDomain: "good.com"
    });
    const overlay = document.getElementById("vk-phishing-warning-overlay");
    expect(overlay).not.toBeNull();
    expect(overlay!.innerHTML).toContain("VAULTKEEPR");
    expect(overlay!.innerHTML).toContain("Suspicious");
  });

  it("showPhishingWarning shows blocklist tag for blocklist type", async () => {
    const { showPhishingWarning } = await import("../../content-src/phishing-warning");
    showPhishingWarning({
      isPhishing: true,
      type: "blocklist",
      matchedDomain: "phish.com"
    });
    const overlay = document.getElementById("vk-phishing-warning-overlay");
    expect(overlay!.innerHTML).toContain("Known phishing");
  });

  it("showPhishingWarning shows fuzzy tag for fuzzy type", async () => {
    const { showPhishingWarning } = await import("../../content-src/phishing-warning");
    showPhishingWarning({
      isPhishing: true,
      type: "fuzzy",
      matchedDomain: "metamask.io",
      legitimateDomain: "metamask.io"
    });
    const overlay = document.getElementById("vk-phishing-warning-overlay");
    expect(overlay!.innerHTML).toContain("Typosquatting");
  });

  it("hidePhishingWarning removes the overlay", async () => {
    const { showPhishingWarning, hidePhishingWarning } = await import("../../content-src/phishing-warning");
    showPhishingWarning({
      isPhishing: true,
      type: "blocklist",
      matchedDomain: "evil.com"
    });
    expect(document.getElementById("vk-phishing-warning-overlay")).not.toBeNull();
    hidePhishingWarning();
    expect(document.getElementById("vk-phishing-warning-overlay")).toBeNull();
  });

  it("showPhishingWarning creates at least 1 button", async () => {
    const { showPhishingWarning } = await import("../../content-src/phishing-warning");
    showPhishingWarning({
      isPhishing: true,
      type: "blocklist",
      matchedDomain: "evil.com",
      legitimateDomain: "good.com"
    });
    const overlay = document.getElementById("vk-phishing-warning-overlay")!;
    const buttons = overlay.querySelectorAll("button");
    expect(buttons.length).toBeGreaterThanOrEqual(1);
  });

  it("showPhishingWarning displays page hostname and legitimate domain in HTML", async () => {
    const { showPhishingWarning } = await import("../../content-src/phishing-warning");
    showPhishingWarning({
      isPhishing: true,
      type: "blocklist",
      matchedDomain: "evil-metamask.com",
      legitimateDomain: "metamask.io"
    });
    const overlay = document.getElementById("vk-phishing-warning-overlay")!;

    expect(overlay.innerHTML).toContain("example.com");
    expect(overlay.innerHTML).toContain("metamask.io");
  });
});