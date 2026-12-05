import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  evaluatePairPrfCoverage,
  evaluatePairPrfCoverageFromStorage,
  sha256Hex,
  type PairPrfCoverageInput
} from "./pairPrfCoverage";

const KEY64 = "0123456789abcdef".repeat(4);
const FOREIGN_KEY64 = "fedcba9876543210".repeat(4);
const BLOB = JSON.stringify({ v: 1, s: "AAAA", n: "BBBB", c: "CCCC" });
const PASSWORD = "correct horse battery staple";

function baseInput(overrides: Partial<PairPrfCoverageInput> = {}): PairPrfCoverageInput {
  return {
    credentials: [{ credentialId: "cred-1" }],
    vaultMode: null,
    cachedPrfPasswordBlob: BLOB,
    payloadAuthType: "password",
    payloadMasterPassword: PASSWORD,
    ...overrides
  };
}

describe("evaluatePairPrfCoverage", () => {
  it("is not covered without enrolled records", () => {
    const r = evaluatePairPrfCoverage(baseInput({ credentials: [] }));
    expect(r).toEqual({ covered: false, verdict: "not-covered-no-records", approximate: false });
  });

  it("rejects a foreign prf-only vault: device key hash mismatches the received key hash", async () => {
    const r = evaluatePairPrfCoverage(baseInput({
      vaultMode: "prf-only",
      payloadAuthType: "passkey",
      credentials: [{ credentialId: "cred-1", passwordHash: await sha256Hex(KEY64) }],
      payloadMasterPassword: FOREIGN_KEY64,
      payloadPasswordHash: await sha256Hex(FOREIGN_KEY64)
    }));
    expect(r).toEqual({ covered: false, verdict: "not-covered-password-hash-mismatch", approximate: false });
  });

  it("covers prf-only mode exactly when the received key equals the enrolled key", async () => {
    const r = evaluatePairPrfCoverage(baseInput({
      vaultMode: "prf-only",
      payloadAuthType: "passkey",
      credentials: [{ credentialId: "cred-1", passwordHash: await sha256Hex(KEY64) }],
      payloadMasterPassword: KEY64,
      payloadPasswordHash: await sha256Hex(KEY64)
    }));
    expect(r).toEqual({ covered: true, verdict: "covered-exact-password-hash", approximate: false });
  });

  it("prf-only mode falls through to the blob checks (no blob -> not covered)", () => {
    const r = evaluatePairPrfCoverage(baseInput({
      vaultMode: "prf-only",
      payloadAuthType: "passkey",
      cachedPrfPasswordBlob: null
    }));
    expect(r).toEqual({ covered: false, verdict: "not-covered-no-blob", approximate: false });
  });

  it("prf-only legacy record without passwordHash still falls back to the approximation", () => {
    const r = evaluatePairPrfCoverage(baseInput({
      vaultMode: "prf-only",
      payloadAuthType: "passkey",
      payloadMasterPassword: KEY64
    }));
    expect(r).toEqual({ covered: true, verdict: "covered-mode-approximate", approximate: true });
  });

  it("rejects hybrid mode without a cached password blob", () => {
    const r = evaluatePairPrfCoverage(baseInput({ cachedPrfPasswordBlob: null }));
    expect(r).toEqual({ covered: false, verdict: "not-covered-no-blob", approximate: false });
  });

  it("covers hybrid mode exactly when the enrolled passwordHash matches", async () => {
    const hash = await sha256Hex(PASSWORD);
    const r = evaluatePairPrfCoverage(baseInput({
      credentials: [{ credentialId: "cred-1", passwordHash: hash }],
      payloadPasswordHash: hash
    }));
    expect(r).toEqual({ covered: true, verdict: "covered-exact-password-hash", approximate: false });
  });

  it("rejects hybrid mode exactly when the enrolled passwordHash mismatches (stale blob)", async () => {
    const hash = await sha256Hex(PASSWORD);
    const other = await sha256Hex("old vault password");
    const r = evaluatePairPrfCoverage(baseInput({
      credentials: [{ credentialId: "cred-1", passwordHash: other }],
      payloadPasswordHash: hash
    }));
    expect(r).toEqual({ covered: false, verdict: "not-covered-password-hash-mismatch", approximate: false });
  });

  it("falls back to the mode approximation without passwordHash", () => {
    const r = evaluatePairPrfCoverage(baseInput({ payloadPasswordHash: undefined }));
    expect(r).toEqual({ covered: true, verdict: "covered-mode-approximate", approximate: true });
  });

  it("falls back to the mode approximation when the record lacks passwordHash", async () => {
    const r = evaluatePairPrfCoverage(baseInput({ payloadPasswordHash: await sha256Hex(PASSWORD) }));
    expect(r).toEqual({ covered: true, verdict: "covered-mode-approximate", approximate: true });
  });

  it("covers a plain cached password equal to the received password", () => {
    const r = evaluatePairPrfCoverage(baseInput({ cachedPrfPasswordBlob: PASSWORD }));
    expect(r).toEqual({ covered: true, verdict: "covered-plain-password-match", approximate: false });
  });

  it("rejects a plain cached password differing from the received password", () => {
    const r = evaluatePairPrfCoverage(baseInput({ cachedPrfPasswordBlob: "other" }));
    expect(r).toEqual({ covered: false, verdict: "not-covered-plain-password-mismatch", approximate: false });
  });
});

describe("sha256Hex", () => {
  it("matches the SHA-256 test vector", async () => {
    expect(await sha256Hex("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
    );
  });
});

describe("evaluatePairPrfCoverageFromStorage", () => {
  beforeEach(() => {
    vi.stubGlobal("chrome", {
      storage: {
        local: {
          get: vi.fn().mockResolvedValue({})
        },
        session: {
          get: vi.fn().mockResolvedValue({})
        }
      }
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("prefers the session blob and evaluates coverage", async () => {
    const hash = await sha256Hex(PASSWORD);
    (chrome.storage.local.get as ReturnType<typeof vi.fn>).mockResolvedValue({
      vaultKeeperPrfCredentials: [{ credentialId: "cred-1", passwordHash: hash }],
      vaultKeeperVaultMode: "hybrid",
      vaultKeeperPrfCachedPassword: JSON.stringify({ v: 1, s: "ZZZZ", n: "YYYY", c: "XXXX" })
    });
    const r = await evaluatePairPrfCoverageFromStorage({
      authType: "password",
      masterPassword: PASSWORD
    });
    expect(r).toEqual({ covered: true, verdict: "covered-exact-password-hash", approximate: false });
    expect(chrome.storage.session.get).toHaveBeenCalledWith("vaultKeeperPrfCachedPassword");
  });

  it("is not covered when nothing is enrolled", async () => {
    (chrome.storage.local.get as ReturnType<typeof vi.fn>).mockResolvedValue({});
    const r = await evaluatePairPrfCoverageFromStorage({
      authType: "passkey",
      masterPassword: PASSWORD
    });
    expect(r).toEqual({ covered: false, verdict: "not-covered-no-records", approximate: false });
  });
});
