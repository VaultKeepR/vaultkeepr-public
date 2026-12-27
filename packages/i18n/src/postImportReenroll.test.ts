import { describe, expect, it } from "vitest";
import { en } from "./translations";
import { fr } from "./fr";

describe("postImportReenroll wording", () => {
  it("gives the explicit French re-enrollment title, body and action", () => {
    expect(fr.postImportReenroll.titleBiometric).toBe("Réactivez la biométrie après l'import");
    expect(fr.postImportReenroll.titlePasskey).toBe("Réactivez votre passkey après l'import");
    expect(fr.postImportReenroll.action).toBe("Réenrôler");
    for (const body of [fr.postImportReenroll.bodyBiometric, fr.postImportReenroll.bodyPasskey]) {
      expect(body).toContain("réenrôlement");
      expect(body).toContain("rafraîchissement");
      expect(body).toContain("mot de passe maître");
    }
  });

  it("gives the natural English re-enrollment title, body and action", () => {
    expect(en.postImportReenroll.titleBiometric).toBe("Re-enable biometrics after import");
    expect(en.postImportReenroll.titlePasskey).toBe("Re-enable your passkey after import");
    expect(en.postImportReenroll.action).toBe("Re-enroll");
    for (const body of [en.postImportReenroll.bodyBiometric, en.postImportReenroll.bodyPasskey]) {
      expect(body).toMatch(/re-enrolling/i);
      expect(body).toMatch(/simple refresh/i);
      expect(body).toContain("master password");
    }
  });

  it("says biometrics were refreshed after a mobile QR import", () => {
    expect(fr.pair.biometricEnabledNotice).toContain("rafraîchi");
    expect(fr.pair.biometricEnabledNotice).toContain("mot de passe maître");
    expect(en.pair.biometricEnabledNotice).toMatch(/refreshed/i);
    expect(fr.pair.biometricSetupNotice).toContain("réenrôlement");
    expect(fr.pair.biometricSettingsAction).toBe("Réenrôler");
  });

  it("confirms that an existing passkey or biometric unlock stays active", () => {
    expect(fr.postImportReenroll.staysActivePasskey).toContain("reste active");
    expect(en.postImportReenroll.staysActivePasskey).toContain("stays active");
    expect(fr.postImportReenroll.staysActiveBiometric).toContain("reste actif");
    expect(en.postImportReenroll.staysActiveBiometric).toContain("stays active");
  });

  it("does not promise passkey unlock in the mobile biometric prompt", () => {
    for (const locale of [en, fr]) {
      expect(locale.postImportReenroll.titleBiometric).not.toMatch(/passkey|clé d'accès/i);
      expect(locale.postImportReenroll.bodyBiometric).not.toMatch(/passkey|clé d'accès/i);
      expect(locale.postImportReenroll.staysActiveBiometric).not.toMatch(/passkey|clé d'accès/i);
    }
  });
});
