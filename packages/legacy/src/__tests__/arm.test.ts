import { describe, expect, it, vi } from "vitest";
import { privateKeyToAccount } from "viem/accounts";
import type { Address } from "viem";
import { armLegacy, isValidEnvelopeCid, isPlaceholderEnvelopeCid } from "../arm";
import { deriveClaimPrivateKey } from "../claimSecret";
import { decryptFromBundle } from "../envelope";
import type { LegacyEnvelopeBundle } from "../types";

const OWNER: Address = "0x1111111111111111111111111111111111111111";
const FRIEND: Address = "0x2222222222222222222222222222222222222222";
const MASTER_KEY = "0x" + "ab".repeat(32);
const VAULT_CID = "bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi";

function addressFor(privateKeyHex: string): Promise<Address> {
  return Promise.resolve(privateKeyToAccount(privateKeyHex as `0x${string}`).address);
}

function baseInput(overrides: Record<string, unknown> = {}) {
  const upload = vi.fn(async () => VAULT_CID);
  const register = vi.fn(async () => ("0x" + "cd".repeat(32)) as `0x${string}`);
  return {
    input: {
      ownerAddress: OWNER,
      masterKey: MASTER_KEY,
      vaultCid: "vault-cid-1234567890",
      delayDays: 180,
      gracePeriodDays: 7,
      beneficiaries: [{ label: "Alice", email: "alice@example.com" }],
      upload,
      register,
      addressForClaimSecret: addressFor,
      claimBaseUrl: "https://vaultkeepr.app",
      ...overrides,
    },
    upload,
    register,
  };
}

describe("armLegacy", () => {
  it("publishes a real envelope CID and registers it with the derived address", async () => {
    const { input, upload, register } = baseInput();
    const result = await armLegacy(input as never);

    expect(upload).toHaveBeenCalledTimes(1);
    expect(register).toHaveBeenCalledTimes(1);
    expect(result.envelopeCid).toBe(VAULT_CID);
    expect(result.txHash).toBe("0x" + "cd".repeat(32));
    expect(result.claims).toHaveLength(1);

    const published = JSON.parse(upload.mock.calls[0][0] as unknown as string) as LegacyEnvelopeBundle;
    const claim = result.claims[0];
    expect(published.envelopes[claim.address.toLowerCase()]).toBeDefined();
    expect(register.mock.calls[0][1]).toEqual([claim.address]);
    expect(claim.claimUrl).toContain("/legacy/claim#");
  });

  it("lets every heir open the published envelope with their claim secret alone", async () => {
    const { input, upload } = baseInput({
      beneficiaries: [
        { label: "Alice", email: "alice@example.com" },
        { label: "Bob", address: FRIEND },
      ],
    });
    const result = await armLegacy(input as never);
    const published = JSON.parse(upload.mock.calls[0][0] as unknown as string) as LegacyEnvelopeBundle;

    for (const claim of result.claims) {
      const opened = decryptFromBundle(deriveClaimPrivateKey(claim.secret), claim.address, published);
      expect(opened.masterKey).toBe(MASTER_KEY);
      expect(opened.vaultCid).toBe(input.vaultCid);
    }
    expect(result.claims.find((c) => c.label === "Bob")?.address).toBe(FRIEND);
    expect(result.claims.find((c) => c.label === "Alice")?.designatedBy).toBe("email");
  });

  it("carries the vault sync key in each encrypted envelope when the caller provides it", async () => {
    const vaultSecretKey = "ef".repeat(32);
    const { input, upload } = baseInput({ vaultSecretKey });
    const result = await armLegacy(input as never);
    const published = JSON.parse(upload.mock.calls[0][0] as unknown as string) as LegacyEnvelopeBundle;
    for (const claim of result.claims) {
      const opened = decryptFromBundle(deriveClaimPrivateKey(claim.secret), claim.address, published);
      expect(opened.masterKey).toBe(MASTER_KEY);
      expect(opened.vaultSecretKey).toBe(vaultSecretKey);
      expect(opened.vaultCid).toBe(input.vaultCid);
    }
  });

  it("refuses a malformed vault sync key before uploading anything", async () => {
    const { input, upload, register } = baseInput({ vaultSecretKey: "not-a-key" });
    await expect(armLegacy(input as never)).rejects.toThrow("legacyErrorActivation");
    expect(upload).not.toHaveBeenCalled();
    expect(register).not.toHaveBeenCalled();
  });

  it("fails, and registers nothing, when the upload fails", async () => {
    const { input, register } = baseInput({
      upload: async () => {
        throw new Error("pin failed");
      },
    });
    await expect(armLegacy(input as never)).rejects.toThrow("pin failed");
    expect(register).not.toHaveBeenCalled();
  });

  it("refuses a placeholder CID instead of writing it on-chain", async () => {
    const { input, register } = baseInput({ upload: async () => "pending:0xabc:1699" });
    await expect(armLegacy(input as never)).rejects.toThrow("legacyErrorEnvelopeUpload");
    expect(register).not.toHaveBeenCalled();
  });

  it("fails when the transaction is refused", async () => {
    const { input } = baseInput({
      register: async () => {
        throw new Error("legacyErrorActivation");
      },
    });
    await expect(armLegacy(input as never)).rejects.toThrow("legacyErrorActivation");
  });

  it("uses the owner address only when the owner is the beneficiary, and refuses that too", async () => {
    const { input } = baseInput({ beneficiaries: [{ label: "Me", address: OWNER }] });
    await expect(armLegacy(input as never)).rejects.toThrow("legacyErrorBeneficiaryIsOwner");
  });

  it("refuses an empty list, a duplicate address and an invalid address", async () => {
    const empty = baseInput({ beneficiaries: [] });
    await expect(armLegacy(empty.input as never)).rejects.toThrow("legacyErrorNoBeneficiary");

    const duplicate = baseInput({
      beneficiaries: [
        { label: "A", address: FRIEND },
        { label: "B", address: FRIEND },
      ],
    });
    await expect(armLegacy(duplicate.input as never)).rejects.toThrow("legacyErrorDuplicateBeneficiary");

    const invalid = baseInput({ beneficiaries: [{ label: "A", address: "0xnot-an-address" }] });
    await expect(armLegacy(invalid.input as never)).rejects.toThrow("legacyErrorInvalidAddress");
  });

  it("refuses an email-only heir when no address derivation is available", async () => {
    const { input } = baseInput({ addressForClaimSecret: undefined });
    await expect(armLegacy(input as never)).rejects.toThrow("legacyErrorActivation");
  });

  it("hands the published claims over before registering and aborts registration if the save fails", async () => {
    const events: string[] = [];
    const register = vi.fn(async () => {
      events.push("register");
      return ("0x" + "cd".repeat(32)) as `0x${string}`;
    });
    const { input } = baseInput({
      upload: async () => {
        events.push("upload");
        return VAULT_CID;
      },
      onEnvelopeReady: async ({ envelopeCid, claims }: any) => {
        events.push("ready");
        expect(envelopeCid).toBe(VAULT_CID);
        expect(claims).toHaveLength(1);
      },
      register,
    });
    await armLegacy(input as never);
    expect(events).toEqual(["upload", "ready", "register"]);

    const blockedRegister = vi.fn(async () => ("0x" + "cd".repeat(32)) as `0x${string}`);
    const blocked = baseInput({
      register: blockedRegister,
      onEnvelopeReady: async () => {
        throw new Error("legacyErrorClaimsNotSaved");
      },
    });
    await expect(armLegacy(blocked.input as never)).rejects.toThrow("legacyErrorClaimsNotSaved");
    expect(blockedRegister).not.toHaveBeenCalled();
  });
});

describe("envelope CID checks", () => {
  it("accepts a real CID and rejects placeholders, blanks and whitespace", () => {
    expect(isValidEnvelopeCid(VAULT_CID)).toBe(true);
    expect(isValidEnvelopeCid("pending:0xabc:1")).toBe(false);
    expect(isValidEnvelopeCid("")).toBe(false);
    expect(isValidEnvelopeCid(" cid with space")).toBe(false);
    expect(isPlaceholderEnvelopeCid("pending:0xabc:1")).toBe(true);
    expect(isPlaceholderEnvelopeCid(VAULT_CID)).toBe(false);
  });
});
