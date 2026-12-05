import { describe, expect, it } from "vitest";
import { encryptVault, generateMasterKey } from "./crypto";
import { decryptWithCandidates, DecryptCandidatesError, isWrongPasswordError } from "./decrypt-candidates";

function sealed(plaintext: string) {
  const key = generateMasterKey();
  const encrypted = encryptVault(plaintext, key, { wipeKeyAfterUse: false });
  return { encrypted, key, wrongKey: generateMasterKey() };
}

describe("decryptWithCandidates", () => {
  it("opens the vault with a later candidate when the first key is wrong", async () => {
    const { encrypted, key, wrongKey } = sealed("hello");

    const result = await decryptWithCandidates(
      encrypted,
      [
      { label: "wrong", deriveKey: () => wrongKey },
      { label: "right", deriveKey: () => key }],
      (plaintext, label) => ({ plaintext, label })
    );

    expect(result).toEqual({ plaintext: "hello", label: "right" });
  });

  it("keeps going after a failed first attempt instead of giving up", async () => {
    const { encrypted, key, wrongKey } = sealed("hello");

    // The wrong key fails on the commitment, which is the failure that used to end the
    // walk in the clients: the next candidate may still be the right one.
    const attempts: string[] = [];
    const result = await decryptWithCandidates(
      encrypted,
      [
      { label: "first", deriveKey: () => wrongKey },
      { label: "second", deriveKey: () => key }],
      (plaintext) => plaintext,
      (failure) => attempts.push(failure.label)
    );

    expect(result).toBe("hello");
    expect(attempts).toEqual(["first"]);
  });

  it("reports the commitment failure when no candidate opens the vault", async () => {
    const { encrypted, wrongKey } = sealed("hello");

    let caught: unknown;
    try {
      await decryptWithCandidates(
        encrypted,
        [{ label: "wrong", deriveKey: () => wrongKey }],
        (plaintext) => plaintext
      );
    } catch (e) {
      caught = e;
    }

    expect(caught).toBeInstanceOf(DecryptCandidatesError);
    expect((caught as DecryptCandidatesError).sawInvalidCommitment).toBe(true);
    expect((caught as DecryptCandidatesError).failures).toEqual([
    { label: "wrong", message: expect.stringContaining("Invalid commitment") }]
    );
  });
});

describe("isWrongPasswordError", () => {
  it("recognises the two failures a wrong key can produce", () => {
    expect(isWrongPasswordError(new Error("Invalid commitment - possible substitution attack"))).toBe(true);
    expect(isWrongPasswordError(new Error("invalid tag"))).toBe(true);
    expect(isWrongPasswordError(new DecryptCandidatesError(true, []))).toBe(true);
  });

  it("does not mistake a file this build cannot read for a wrong password", () => {
    expect(isWrongPasswordError(new Error("Version d'export chiffré non supportée (99)."))).toBe(false);
    expect(isWrongPasswordError(new Error("Missing commitment for v3+ vault - integrity check required"))).toBe(false);
    expect(isWrongPasswordError(new Error("Aucun coffre enregistré."))).toBe(false);
    expect(isWrongPasswordError(undefined)).toBe(false);
  });
});
