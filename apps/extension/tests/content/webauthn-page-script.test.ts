import { describe, it, expect, vi, beforeEach } from "vitest";
import { setupDOM } from "../helpers/dom-mock";
import { installChromeMock } from "../helpers/chrome-mock";

function stubNativeCredentials() {
  const create = vi.fn(async () => null);
  const get = vi.fn(async () => null);
  Object.defineProperty(globalThis.navigator, "credentials", {
    configurable: true,
    value: { create, get }
  });
  return { create, get };
}

beforeEach(() => {
  setupDOM(`<html><body></body></html>`);
  installChromeMock();
  vi.resetModules();
});

describe("content-src/webauthn-page-script.ts", () => {
  it("leaves native WebAuthn untouched on the web vault origin (PRF enroll/unlock)", async () => {
    setupDOM(`<html><body></body></html>`, "https://app.vaultkeepr.xyz/vault");
    const native = stubNativeCredentials();
    await import("../../content-src/webauthn-page-script");
    const creds = (globalThis.navigator as any).credentials;
    expect(creds.create).toBe(native.create);
    expect(creds.get).toBe(native.get);
  });

  it("leaves native WebAuthn untouched on localhost dev vault", async () => {
    setupDOM(`<html><body></body></html>`, "https://localhost:3000/vault");
    const native = stubNativeCredentials();
    await import("../../content-src/webauthn-page-script");
    const creds = (globalThis.navigator as any).credentials;
    expect(creds.create).toBe(native.create);
    expect(creds.get).toBe(native.get);
  });

  it("keeps passive login hooks without crashing when WebAuthn is unavailable", async () => {
    setupDOM(`<html><body></body></html>`, "http://example.test/login");
    Object.defineProperty(globalThis.navigator, "credentials", { configurable: true, value: undefined });
    const fetch = vi.fn(async () => ({ ok: true }));
    Object.defineProperty(window, "fetch", { configurable: true, writable: true, value: fetch });
    await expect(import("../../content-src/webauthn-page-script")).resolves.toBeDefined();
    expect(window.fetch).not.toBe(fetch);
    expect((globalThis.navigator as any).credentials).toBeUndefined();
  });

  it("installs the interceptor on third-party origins", async () => {
    setupDOM(`<html><body></body></html>`, "https://example.com");
    const native = stubNativeCredentials();
    await import("../../content-src/webauthn-page-script");
    const creds = (globalThis.navigator as any).credentials;
    expect(creds.create).not.toBe(native.create);
    expect(creds.get).not.toBe(native.get);
  });
});
