import { describe, it, expect, vi } from "vitest";

describe("uiHelpers.ts — isPasskeyPrfAvailable", () => {
  it("returns false when window is undefined", async () => {
    const origWindow = globalThis.window;
    try {
      (globalThis as any).window = undefined;
      const mod = await import("../../popup-src/src/lib/uiHelpers");
      expect(mod.isPasskeyPrfAvailable()).toBe(false);
    } finally {
      (globalThis as any).window = origWindow;
    }
  });

  it("returns false when PublicKeyCredential is missing", async () => {
    const origWindow = globalThis.window;
    try {
      (globalThis as any).window = { PublicKeyCredential: undefined };
      const mod = await import("../../popup-src/src/lib/uiHelpers");
      expect(mod.isPasskeyPrfAvailable()).toBe(false);
    } finally {
      (globalThis as any).window = origWindow;
    }
  });

  it("returns true when window has PublicKeyCredential", async () => {
    const origWindow = globalThis.window;
    const origDesc = Object.getOwnPropertyDescriptor(globalThis, "navigator");
    try {
      (globalThis as any).window = { PublicKeyCredential: {} };
      Object.defineProperty(globalThis, "navigator", {
        value: { userAgent: "Chrome/120.0.0.0" },
        writable: true,
        configurable: true
      });
      const mod = await import("../../popup-src/src/lib/uiHelpers");
      expect(mod.isPasskeyPrfAvailable()).toBe(true);
    } finally {
      (globalThis as any).window = origWindow;
      if (origDesc) Object.defineProperty(globalThis, "navigator", origDesc);
    }
  });
});