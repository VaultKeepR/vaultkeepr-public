import { describe, it, expect } from "vitest";
import {
  buildPairSendVault,
  resolvePairSendPassword,
  pairAuthType } from
"../../popup-src/src/lib/pairSendPayload.js";
import { encryptPasswordForPrf } from "../../lib/prf-password-crypto";

describe("buildPairSendVault", () => {
  it("builds the full vault shape consumed by receivers", () => {
    const entries = [{ id: "e1", url: "", username: "u", password: "p" }];
    const vault = buildPairSendVault(entries, {
      folders: ["Work"],
      documents: [{ id: "d1" }],
      cloudFiles: [{ id: "f1" }],
      cloudFolders: ["Photos"]
    });

    expect(vault.version).toBe(1);
    expect(typeof vault.createdAt).toBe("string");
    expect(vault.entries).toBe(entries);
    expect(vault.folders).toEqual(["Work"]);
    expect(vault.documents).toEqual([{ id: "d1" }]);
    expect(vault.cloudFiles).toEqual([{ id: "f1" }]);
    expect(vault.cloudFolders).toEqual(["Photos"]);
  });

  it("defaults missing collections to empty arrays", () => {
    const vault = buildPairSendVault([], {});
    expect(vault.folders).toEqual([]);
    expect(vault.documents).toEqual([]);
    expect(vault.cloudFiles).toEqual([]);
    expect(vault.cloudFolders).toEqual([]);
  });

  it("coerces non-array extras to empty arrays", () => {
    const vault = buildPairSendVault([], {
      folders: undefined,
      documents: null as unknown as unknown[],
      cloudFiles: "x" as unknown as unknown[],
      cloudFolders: 42 as unknown as unknown[]
    });
    expect(vault.folders).toEqual([]);
    expect(vault.documents).toEqual([]);
    expect(vault.cloudFiles).toEqual([]);
    expect(vault.cloudFolders).toEqual([]);
  });

  it("never emits the legacy identities subset field", () => {
    const vault = buildPairSendVault([{ id: "e1" }], {});
    expect(Object.keys(vault)).not.toContain("identities");
  });
});

describe("resolvePairSendPassword", () => {
  it("prefers the decrypted cached password from the background", () => {
    const result = resolvePairSendPassword("cached-pwd", "ignored-stored");
    expect(result).toEqual({ status: "ok", password: "cached-pwd" });
  });

  it("uses the stored value when it is a raw password (prf-only vault)", () => {
    const result = resolvePairSendPassword(null, "raw-prf-key-password");
    expect(result).toEqual({ status: "ok", password: "raw-prf-key-password" });
  });

  it("refuses when the stored value is an encrypted PRF blob (v1)", async () => {
    const blob = await encryptPasswordForPrf("real-password", "prf-key");
    const result = resolvePairSendPassword(null, blob);
    expect(result).toEqual({ status: "prf-blob" });
  });

  it("refuses when the stored value is an encrypted PRF blob (v2)", async () => {
    const blob = await encryptPasswordForPrf(
      "real-password",
      "prf-key",
      "cred-id"
    );
    const result = resolvePairSendPassword(null, blob);
    expect(result).toEqual({ status: "prf-blob" });
  });

  it("refuses when neither cached password nor stored value exists", () => {
    expect(resolvePairSendPassword(null, undefined)).toEqual({
      status: "prf-blob"
    });
    expect(resolvePairSendPassword(null, null)).toEqual({ status: "prf-blob" });
  });
});

describe("pairAuthType", () => {
  it("derives passkey from a 64-char secret", () => {
    expect(pairAuthType("a".repeat(64))).toBe("passkey");
  });

  it("derives password from any other secret shape", () => {
    expect(pairAuthType("short")).toBe("password");
    expect(pairAuthType("a".repeat(65))).toBe("password");
  });
});
