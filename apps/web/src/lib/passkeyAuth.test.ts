import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { isPasskeyFormatSignature, verifyPasskeySignature } from "./passkeyAuth";

describe("isPasskeyFormatSignature", () => {
  it("détecte le préfixe legacy", () => {
    expect(isPasskeyFormatSignature("0xpasskey")).toBe(true);
    expect(isPasskeyFormatSignature("0xpasskey0123abcdef")).toBe(true);
  });

  it("ignore les autres formats", () => {
    expect(isPasskeyFormatSignature("0xdeadbeef")).toBe(false);
    expect(isPasskeyFormatSignature("0x" + "a".repeat(130))).toBe(false);
    expect(isPasskeyFormatSignature("")).toBe(false);
    expect(isPasskeyFormatSignature(null)).toBe(false);
    expect(isPasskeyFormatSignature(undefined)).toBe(false);
  });
});

describe("verifyPasskeySignature — P0-#4 rejet systématique", () => {
  const originalFlag = process.env.ENABLE_PASSKEY_AUTH;

  beforeEach(() => {

    delete process.env.ENABLE_PASSKEY_AUTH;
  });

  afterEach(() => {
    if (originalFlag === undefined) {
      delete process.env.ENABLE_PASSKEY_AUTH;
    } else {
      process.env.ENABLE_PASSKEY_AUTH = originalFlag;
    }
  });

  it("rejette une signature passkey forgée à partir du rawId (vecteur historique)", () => {

    const addr = "0xdeadbeefdeadbeefdeadbeefdeadbeefdeadbeef";
    const rawId = addr.toLowerCase().replace(/^0x/, "");
    const payload = JSON.stringify({ rawId });
    const hex = Buffer.from(payload, "utf8").toString("hex");
    const forged = "0xpasskey" + hex;

    expect(verifyPasskeySignature(addr, forged)).toBe(false);
  });

  it("rejette même quand ENABLE_PASSKEY_AUTH=1 (pas de vraie vérif WebAuthn)", () => {
    process.env.ENABLE_PASSKEY_AUTH = "1";
    expect(
      verifyPasskeySignature("0xabc", "0xpasskey" + "00".repeat(10))
    ).toBe(false);
  });

  it("retourne false pour une signature qui n'est pas au format passkey", () => {
    expect(verifyPasskeySignature("0xabc", "0xdeadbeef")).toBe(false);
    expect(verifyPasskeySignature("0xabc", "")).toBe(false);
  });
});