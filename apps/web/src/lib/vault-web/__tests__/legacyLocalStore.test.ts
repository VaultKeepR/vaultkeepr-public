import { describe, expect, it } from "vitest";
import {
  decryptLegacyLocalValue,
  encryptLegacyLocalValue
} from "@/lib/vault-web/legacyLocalStore";

const KEY_A = new Uint8Array(32).fill(7);
const KEY_B = new Uint8Array(32).fill(9);
const payload = {
  claims: [{ label: "Alice", secret: "claim-secret-value", claimUrl: "https://app.test/claim#x" }]
};

describe("legacy local encrypted store", () => {
  it("round-trips an object without exposing its plaintext", () => {
    const stored = encryptLegacyLocalValue(KEY_A, payload);
    expect(stored).not.toContain("claim-secret-value");
    expect(stored).not.toContain("Alice");
    expect(decryptLegacyLocalValue(KEY_A, stored)).toEqual(payload);
  });

  it("refuses decryption with another vault key or corrupted ciphertext", () => {
    const stored = encryptLegacyLocalValue(KEY_A, payload);
    expect(decryptLegacyLocalValue(KEY_B, stored)).toBeNull();
    expect(decryptLegacyLocalValue(KEY_A, stored.replace(/"ciphertext":"[0-9a-f]+"/, '"ciphertext":"00"'))).toBeNull();
    expect(decryptLegacyLocalValue(KEY_A, "not-json")).toBeNull();
  });

  it("still reads a legacy plaintext payload for migration", () => {
    expect(decryptLegacyLocalValue(KEY_A, JSON.stringify(payload))).toEqual(payload);
  });
});
