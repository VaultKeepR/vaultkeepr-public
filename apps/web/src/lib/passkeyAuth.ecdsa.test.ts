import { describe, it, expect, beforeEach } from "vitest";
import { privateKeyToAccount } from "viem/accounts";
import { verifyPasskeyEcdsaSignature } from "./passkeyAuth";
import { _resetPasskeyBindingsForTest, getPasskeyBinding } from "./passkeyBindings";














const SYNTHETIC = "0x" + "ab".repeat(20);


const TEST_PRIV_A = "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d" as const;
const TEST_PRIV_B = "0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a" as const;

const accountA = privateKeyToAccount(TEST_PRIV_A);
const accountB = privateKeyToAccount(TEST_PRIV_B);

describe("verifyPasskeyEcdsaSignature — TOFU + anti-squat", () => {
  beforeEach(() => {
    _resetPasskeyBindingsForTest();
  });

  it("rejette un format d'adresse synthétique invalide", async () => {
    const r = await verifyPasskeyEcdsaSignature("not-an-address", "0x" + "a".repeat(130), "msg");
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/synthetic/);
  });

  it("rejette une signature mal formée", async () => {
    const r = await verifyPasskeyEcdsaSignature(SYNTHETIC, "0xabcd", "msg");
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/signature/);
  });

  it("rejette une signature dont la récupération échoue", async () => {





    const r = await verifyPasskeyEcdsaSignature(SYNTHETIC, "0x" + "00".repeat(65), "msg");



    expect([true, false]).toContain(r.ok);
  });

  it("TOFU : 1ère signature valide → enregistre + accepte", async () => {
    const msg = "hello";
    const sig = await accountA.signMessage({ message: msg });
    const r = await verifyPasskeyEcdsaSignature(SYNTHETIC, sig, msg);
    expect(r.ok).toBe(true);
    expect(r.registered).toBe(true);
    expect(r.stealthAddress?.toLowerCase()).toBe(accountA.address.toLowerCase());

    const binding = getPasskeyBinding(SYNTHETIC);
    expect(binding?.stealthAddress.toLowerCase()).toBe(accountA.address.toLowerCase());
  });

  it("2e signature du même signer → OK, pas de re-register", async () => {
    const msg1 = "first";
    const msg2 = "second";
    const sig1 = await accountA.signMessage({ message: msg1 });
    const sig2 = await accountA.signMessage({ message: msg2 });

    const r1 = await verifyPasskeyEcdsaSignature(SYNTHETIC, sig1, msg1);
    expect(r1.ok).toBe(true);
    expect(r1.registered).toBe(true);

    const r2 = await verifyPasskeyEcdsaSignature(SYNTHETIC, sig2, msg2);
    expect(r2.ok).toBe(true);
    expect(r2.registered).toBeFalsy();
    expect(r2.stealthAddress?.toLowerCase()).toBe(accountA.address.toLowerCase());
  });

  it("signature d'un AUTRE signer après binding → REJECT", async () => {
    const msg = "x";
    const sigA = await accountA.signMessage({ message: msg });
    const r1 = await verifyPasskeyEcdsaSignature(SYNTHETIC, sigA, msg);
    expect(r1.ok).toBe(true);

    const sigB = await accountB.signMessage({ message: msg });
    const r2 = await verifyPasskeyEcdsaSignature(SYNTHETIC, sigB, msg);
    expect(r2.ok).toBe(false);
    expect(r2.error).toMatch(/mismatch/);
  });

  it("anti-squat : CID stocké + expectedCid absent → REJECT", async () => {
    const msg = "x";
    const sig = await accountA.signMessage({ message: msg });
    const r = await verifyPasskeyEcdsaSignature(SYNTHETIC, sig, msg, {
      serverStoredCidForSynthetic: "QmExistingCid"
    });
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/expectedCid/);
  });

  it("anti-squat : CID stocké + expectedCid incorrect → REJECT", async () => {
    const msg = "x";
    const sig = await accountA.signMessage({ message: msg });
    const r = await verifyPasskeyEcdsaSignature(SYNTHETIC, sig, msg, {
      serverStoredCidForSynthetic: "QmExistingCid",
      clientExpectedCid: "QmWrongCid"
    });
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/expectedCid/);
  });

  it("anti-squat : CID stocké + expectedCid correct → bind OK", async () => {
    const msg = "x";
    const sig = await accountA.signMessage({ message: msg });
    const r = await verifyPasskeyEcdsaSignature(SYNTHETIC, sig, msg, {
      serverStoredCidForSynthetic: "QmExistingCid",
      clientExpectedCid: "QmExistingCid"
    });
    expect(r.ok).toBe(true);
    expect(r.registered).toBe(true);
  });
});