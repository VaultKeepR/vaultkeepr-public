import { describe, expect, it } from "vitest";
import { readFileSync } from "fs";
import { resolve } from "path";

function readFile(relPath: string): string {
  return readFileSync(resolve(import.meta.dirname, relPath), "utf-8");
}

describe("Android LegacyScreen — on-device legacy arming", () => {
  const src = readFile("./LegacyScreen.tsx");

  it("arms from the device with a real encrypted envelope and never shows the web-only stub", () => {
    expect(src).toContain("armLegacyOnDevice");
    expect(src).toContain("resolveCurrentVaultCid");
    expect(src).toContain("saveLegacyPendingClaims");
    expect(src).toContain("promoteLegacyClaims");
    expect(src).toContain("loadLegacyClaims");
    expect(src).toContain("onEnvelopeReady");
    expect(src).not.toContain("legacy.armFromWeb");
    expect(src).not.toContain("pending:");
  });

  it("reads the stored account key, signs the owner proof and re-arms by revoking the active legacy first", () => {
    expect(src).toContain("getStoredSecretKey");
    expect(src).toContain("identityFromKey");
    expect(src).toContain("revokeLegacyOnChain");
    expect(src).toContain('t("legacy.rearmConfirm")');
    expect(src).toContain('t("legacy.errorRearmRevoked")');
  });

  it("shows and shares the per-beneficiary claim links", () => {
    expect(src).toContain('t("legacy.claimsTitle")');
    expect(src).toContain('t("legacy.claimsHint")');
    expect(src).toContain("handleShareClaim");
    expect(src).toContain('t("legacy.claimLinkShare")');
    expect(src).toContain("Share.share");
  });

  it("checks the invite response before reporting success and maps refusals", () => {
    const fetchIndex = src.indexOf("/api/legacy/invite");
    const okCheck = src.indexOf("if (!res.ok)", fetchIndex);
    const success = src.indexOf("legacy.inviteSent", fetchIndex);
    expect(fetchIndex).toBeGreaterThan(-1);
    expect(okCheck).toBeGreaterThan(fetchIndex);
    expect(success).toBeGreaterThan(okCheck);
    expect(src).toContain("legacy.inviteErrorPremium");
    expect(src).toContain("legacy.inviteErrorProof");
    expect(src).toContain("legacy.inviteErrorGeneric");
  });

  it("pins the legacy contract and Pimlico proxy in EAS preview and production", () => {
    const eas = JSON.parse(readFile("../../eas.json")) as {
      build: Record<string, { env?: Record<string, string> }>;
    };
    for (const profile of ["preview", "production"]) {
      expect(eas.build[profile]?.env?.EXPO_PUBLIC_LEGACY_CONTRACT_ADDRESS).toBe(
        "0xaa39bc6e586bcb91b273e41f8d830b2e826d5d04"
      );
      expect(eas.build[profile]?.env?.EXPO_PUBLIC_PIMLICO_PROXY_URL).toBe(
        "https://vault.vaultkeepr.xyz/api/relay/bundler"
      );
    }
  });
});
