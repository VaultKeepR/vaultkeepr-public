// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  base64UrlDecode,
  base64UrlEncode,
  derivePrfKeyForCredential,
  enrollPrfCredential,
  getPrfSalt
} from "../prf";

describe("getPrfSalt", () => {
  it("returns the 32-byte VaultKeepR PRF bootstrap salt", () => {
    const salt = getPrfSalt();
    expect(salt).toHaveLength(32);
    const text = new TextDecoder().decode(salt).replace(/\0+$/, "");
    expect(text).toBe("VaultKeepR-PRF-Bootstrap");
  });

  it("is deterministic across calls", () => {
    expect(getPrfSalt()).toEqual(getPrfSalt());
  });
});

describe("base64url helpers", () => {
  it("round-trips arbitrary bytes", () => {
    const bytes = new Uint8Array([0, 1, 2, 250, 251, 252, 253, 254, 255]);
    expect(base64UrlDecode(base64UrlEncode(bytes))).toEqual(bytes);
  });

  it("emits a url-safe unpadded alphabet", () => {
    const encoded = base64UrlEncode(new Uint8Array([251, 255, 254]));
    expect(encoded).not.toContain("+");
    expect(encoded).not.toContain("/");
    expect(encoded).not.toContain("=");
  });
});

describe("enrollPrfCredential", () => {
  afterEach(() => {
    delete (window as unknown as { PublicKeyCredential?: unknown }).PublicKeyCredential;
  });

  it("creates a prf-capable credential and returns its base64url id", async () => {
    (window as unknown as { PublicKeyCredential: unknown }).PublicKeyCredential = function PublicKeyCredentialStub() {};
    const rawId = new Uint8Array(8).fill(7);
    let capturedCreate: unknown = null;
    const create = vi.fn(async (options: unknown) => {
      capturedCreate = options;
      return { rawId: rawId.buffer, getClientExtensionResults: () => ({ prf: { enabled: true } }) };
    });
    Object.defineProperty(window.navigator, "credentials", { configurable: true, value: { create } });
    const credentialId = await enrollPrfCredential();
    expect(credentialId).toBe(base64UrlEncode(rawId));
    const publicKey = (capturedCreate as { publicKey: Record<string, unknown> }).publicKey;
    const rp = publicKey.rp as { name: string; id: string };
    expect(rp.name).toBe("VaultKeepR");
    expect(rp.id).toBe(window.location.hostname);
    const user = publicKey.user as { id: ArrayBuffer; name: string; displayName: string };
    expect(new Uint8Array(user.id)).toHaveLength(16);
    expect(user.name).toBe("VaultKeepR");
    expect(publicKey.authenticatorSelection).toEqual({ residentKey: "preferred", userVerification: "required" });
    expect(publicKey.pubKeyCredParams).toEqual([
      { type: "public-key", alg: -7 },
      { type: "public-key", alg: -257 }
    ]);
    const extensions = publicKey.extensions as { prf: { eval: { first: ArrayBuffer } } };
    expect(new Uint8Array(extensions.prf.eval.first)).toEqual(getPrfSalt());
  });

  it("rejects enrollment when the authenticator lacks prf support", async () => {
    (window as unknown as { PublicKeyCredential: unknown }).PublicKeyCredential = function PublicKeyCredentialStub() {};
    const create = vi.fn(async () => ({
      rawId: new Uint8Array(8).buffer,
      getClientExtensionResults: () => ({ prf: { enabled: false } })
    }));
    Object.defineProperty(window.navigator, "credentials", { configurable: true, value: { create } });
    await expect(enrollPrfCredential()).rejects.toThrow("passkeyNotSupported");
  });

  it("rejects enrollment when webauthn is unavailable", async () => {
    await expect(enrollPrfCredential()).rejects.toThrow("prf-unavailable");
  });
});

describe("derivePrfKeyForCredential", () => {
  it("evaluates the prf extension against the enrolled credential", async () => {
    const rawId = base64UrlDecode("test-credential-id");
    const first = new Uint8Array(32).fill(3);
    let capturedOptions: unknown = null;
    const get = vi.fn(async (options: unknown) => {
      capturedOptions = options;
      return { getClientExtensionResults: () => ({ prf: { results: { first: first.buffer } } }) };
    });
    Object.defineProperty(window.navigator, "credentials", { configurable: true, value: { get } });
    const prfKey = await derivePrfKeyForCredential("test-credential-id");
    expect(prfKey).toEqual(first);
    expect(get).toHaveBeenCalledTimes(1);
    const publicKey = (capturedOptions as { publicKey: Record<string, unknown> }).publicKey;
    const allowCredentials = publicKey.allowCredentials as { type: string; id: ArrayBuffer }[];
    expect(allowCredentials).toHaveLength(1);
    expect(allowCredentials[0].type).toBe("public-key");
    expect(new Uint8Array(allowCredentials[0].id)).toEqual(rawId);
    expect(publicKey.userVerification).toBe("required");
    const extensions = publicKey.extensions as { prf: { eval: { first: ArrayBuffer } } };
    expect(new Uint8Array(extensions.prf.eval.first)).toEqual(getPrfSalt());
  });

  it("rejects when the assertion carries no prf results", async () => {
    const get = vi.fn(async () => ({ getClientExtensionResults: () => ({}) }));
    Object.defineProperty(window.navigator, "credentials", { configurable: true, value: { get } });
    await expect(derivePrfKeyForCredential("test-credential-id")).rejects.toThrow("prf-unavailable");
  });
});
