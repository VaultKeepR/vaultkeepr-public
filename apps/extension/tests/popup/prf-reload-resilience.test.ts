/**
 * Regression coverage — VK-EXT-PASSKEY-RELOAD-20261215
 *
 * An extension page must leave the WebAuthn RP ID blank so Chromium maps it to the
 * canonical `chrome-extension://<id>` relying party. Passing the bare extension id
 * created a distinct relying party and made the passkey disappear after an extension
 * reload/update. These tests also lock the non-secret diagnostic line and the
 * credential health state machine used by the lock screen and Security view.
 */
import { describe, it, expect, beforeEach } from "vitest";
import {
  buildPrfCreateOptions,
  buildPrfGetOptions,
  buildPrfSalt,
  buildPrfDiagnosticLine,
  getCanonicalExtensionRpId
} from "../../popup-src/src/lib/prfWebauthn";
import {
  classifyPrfCredential,
  mapPrfUnlockError,
  selectPrfUnlockCredentials,
  summarizePrfCredentials
} from "../../popup-src/src/lib/prfPasskeyState";

const EXT_ID = "abcdefghijklmnopabcdefghijklmnop";
const CANONICAL_RP = `chrome-extension://${EXT_ID}`;

beforeEach(() => {
  (globalThis as any).chrome = { runtime: { id: EXT_ID } };
});

describe("PRF WebAuthn RP ID is left to Chromium", () => {
  it("does not pass an explicit rp.id on enrollment", () => {
    const options = buildPrfCreateOptions({
      userId: new TextEncoder().encode("vk-test-device"),
      userName: "vk-test-device",
      prfSalt: buildPrfSalt()
    });
    expect(options.publicKey?.rp?.id).toBeUndefined();
    expect(options.publicKey?.rp?.name).toBe("VaultKeepR");
  });

  it("does not pass an explicit rpId on unlock and restricts to the local device hint", () => {
    const options = buildPrfGetOptions({ prfSalt: buildPrfSalt() });
    expect(options.publicKey).not.toHaveProperty("rpId");
    expect((options.publicKey as any)?.hints).toEqual(["client-device"]);
  });

  it("reports the canonical extension RP ID for diagnostics", () => {
    expect(getCanonicalExtensionRpId()).toBe(CANONICAL_RP);
    (globalThis as any).chrome = {};
    expect(getCanonicalExtensionRpId()).toBeUndefined();
  });
});

describe("non-secret PRF diagnostic line", () => {
  it("prints extension id, canonical rpId, credential prefix and build sha only", () => {
    const line = buildPrfDiagnosticLine({
      credentialId: "AQIDBAUGBwgJCgsMDQ4PEBESExQ",
      buildSha: "73063ead5019"
    });
    expect(line).toContain(EXT_ID);
    expect(line).toContain(CANONICAL_RP);
    expect(line).toContain("AQIDBAUG");
    expect(line).not.toContain("AQIDBAUGBwgJCgsMDQ4PEBESExQ");
    expect(line).toContain("73063ead5019");
    expect(line.toLowerCase()).not.toContain("password");
    expect(line.toLowerCase()).not.toContain("secret");
  });
});

describe("PRF credential health", () => {
  const base = {
    credentialId: "cred-1",
    createdAt: "2026-12-13T00:00:00.000Z",
    lastUsedAt: null
  };

  it("marks a freshly enrolled credential on the canonical RP ID as usable", () => {
    expect(
      classifyPrfCredential({ ...base, rpId: CANONICAL_RP }, CANONICAL_RP)
    ).toBe("usable");
  });

  it("marks a legacy record without rpId as unverified, not silently valid", () => {
    expect(classifyPrfCredential(base, CANONICAL_RP)).toBe("unverified");
  });

  it("marks a record enrolled with the bare extension id as stale", () => {
    expect(
      classifyPrfCredential({ ...base, rpId: EXT_ID }, CANONICAL_RP)
    ).toBe("stale");
  });

  it("ignores a legacy failed-attempt marker so a cancelled picker never hides the key", () => {
    const failed = {
      ...base,
      rpId: CANONICAL_RP,
      unavailableAt: "2026-12-15T16:00:00.000Z"
    };
    expect(classifyPrfCredential(failed, CANONICAL_RP)).toBe("usable");
    const summary = summarizePrfCredentials([failed], CANONICAL_RP);
    expect(summary.canAttempt).toBe(true);
    expect(summary.usable).toBe(1);
    expect(summary.unavailable).toBe(0);
  });

  it("offers legacy unavailable markers for retry but keeps a mismatched-RP record out", () => {
    const creds = [
      { ...base, rpId: EXT_ID },
      { ...base, credentialId: "cred-2", rpId: CANONICAL_RP, unavailableAt: "2026-12-15T16:00:00.000Z" },
      { ...base, credentialId: "cred-3" },
      { ...base, credentialId: "cred-4", rpId: CANONICAL_RP }
    ];
    expect(selectPrfUnlockCredentials(creds, CANONICAL_RP).map((c) => c.credentialId))
      .toEqual(["cred-2", "cred-3", "cred-4"]);
  });

  it("hides the passkey action only when every stored credential is stale", () => {
    const summary = summarizePrfCredentials(
      [{ ...base, rpId: EXT_ID }],
      CANONICAL_RP
    );
    expect(summary.canAttempt).toBe(false);
    expect(summary.stale).toBeGreaterThan(0);
    expect(summary.usable).toBe(0);
  });

  it("maps NotAllowedError to an ambiguous picker message instead of claiming absence", () => {
    const mapping = mapPrfUnlockError(
      Object.assign(new Error("cancelled"), { name: "NotAllowedError" })
    );
    expect(mapping).toEqual({
      kind: "ambiguous",
      statusKey: "passkey.unlockCancelledOrUnavailable"
    });
    if (mapping.kind === "ambiguous") {
      expect(mapping.statusKey).not.toBe("passkey.staleOnDevice");
      expect(mapping.statusKey).not.toBe("passkey.missingOnDevice");
    }
    expect(mapPrfUnlockError(new Error("hardware failure"))).toEqual({
      kind: "error",
      message: "hardware failure"
    });
  });
});
