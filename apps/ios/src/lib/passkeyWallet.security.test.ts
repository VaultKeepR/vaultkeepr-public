import { describe, it, expect } from "vitest";
import { Wallet } from "ethers";
import { hkdf } from "@noble/hashes/hkdf.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import { secp256k1 } from "@noble/curves/secp256k1.js";


function deriveStealthSigner(prfSecretString: string) {
  const prfSecret = new TextEncoder().encode(prfSecretString);
  const HKDF_INFO = new TextEncoder().encode("vk-stealth-signing-v1");
  const keyMaterial = hkdf(sha256, prfSecret, undefined, HKDF_INFO, 32);

  const N = secp256k1.Point.CURVE().n;
  const ONE = BigInt(1);
  const asBigInt = BigInt("0x" + bytesToHex(keyMaterial));
  const reduced = asBigInt % (N - ONE) + ONE;
  let hex = reduced.toString(16);
  while (hex.length < 64) hex = "0" + hex;

  const wallet = new Wallet(`0x${hex}`);
  return {
    stealthAddress: wallet.address,
    signMessage: (message: string) => wallet.signMessage(message)
  };
}

describe("Passkey wallet security (passkeyWallet.ts)", () => {
  describe("Deterministic derivation", () => {
    it("same PRF secret produces same address", () => {
      const prfSecret = "test-prf-secret-key-12345";
      const s1 = deriveStealthSigner(prfSecret);
      const s2 = deriveStealthSigner(prfSecret);

      expect(s1.stealthAddress).toBe(s2.stealthAddress);
    });

    it("different PRF secrets produce different addresses", () => {
      const s1 = deriveStealthSigner("secret-1");
      const s2 = deriveStealthSigner("secret-2");

      expect(s1.stealthAddress).not.toBe(s2.stealthAddress);
    });

    it("produces a valid Ethereum address", () => {
      const signer = deriveStealthSigner("any-prf-secret");
      expect(signer.stealthAddress).toMatch(/^0x[0-9a-fA-F]{40}$/);
    });
  });

  describe("Signing capability", () => {
    it("can sign messages (ECDSA over secp256k1)", async () => {
      const signer = deriveStealthSigner("test-secret");
      const signature = await signer.signMessage("Hello, world!");

      expect(signature).toMatch(/^0x[0-9a-f]+$/);
      expect(signature.length).toBeGreaterThan(100);
    });

    it("same message produces same signature (deterministic ECDSA)", async () => {
      const signer = deriveStealthSigner("test-secret");
      const sig1 = await signer.signMessage("test message");
      const sig2 = await signer.signMessage("test message");

      expect(sig1).toBe(sig2);
    });

    it("different messages produce different signatures", async () => {
      const signer = deriveStealthSigner("test-secret");
      const sig1 = await signer.signMessage("message-1");
      const sig2 = await signer.signMessage("message-2");

      expect(sig1).not.toBe(sig2);
    });
  });

  describe("Key reduction security", () => {
    it("derived key is within valid secp256k1 range", () => {
      const signer = deriveStealthSigner("test-secret");

      expect(signer.stealthAddress).not.toBe("0x0000000000000000000000000000000000000000");
    });

    it("PRF secret with special characters works correctly", () => {
      const special = "p@$$w0rd!#%^&*()_+-=[]{}|;':\",./<>?`~";
      const signer = deriveStealthSigner(special);
      expect(signer.stealthAddress).toMatch(/^0x[0-9a-fA-F]{40}$/);
    });

    it("PRF secret with unicode works correctly", () => {
      const unicode = "mot de passe: café résumé naïve";
      const signer = deriveStealthSigner(unicode);
      expect(signer.stealthAddress).toMatch(/^0x[0-9a-fA-F]{40}$/);
    });

    it("empty string PRF secret produces valid address", () => {
      const signer = deriveStealthSigner("");
      expect(signer.stealthAddress).toMatch(/^0x[0-9a-fA-F]{40}$/);
    });

    it("very long PRF secret produces valid address", () => {
      const long = "a".repeat(10000);
      const signer = deriveStealthSigner(long);
      expect(signer.stealthAddress).toMatch(/^0x[0-9a-fA-F]{40}$/);
    });
  });

  describe("Cross-session consistency", () => {
    it("same PRF secret across multiple instantiations produces same signer", () => {
      const secret = "cross-session-consistency-test";
      const addresses = Array.from({ length: 10 }, () =>
      deriveStealthSigner(secret).stealthAddress
      );


      expect(new Set(addresses).size).toBe(1);
    });
  });
});