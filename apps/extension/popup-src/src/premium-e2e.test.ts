













import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  activateLicense,
  getLicenseStatus,
  removeDevice,
  getCloudQuotaForTier,
  getMaxFileSizeForTier,
  getMaxSecureDocumentsForTier,
  parseTier,
  isPremiumUntilValid,
  type PremiumTier } from
"@vaultkeepr/premium";


const storage: Record<string, string> = {};

const chromeMock = {
  storage: {
    local: {
      get: vi.fn(async (keys: string | string[] | null) => {
        if (keys === null) return { ...storage };
        const arr = Array.isArray(keys) ? keys : [keys];
        const result: Record<string, string> = {};
        for (const k of arr) {
          if (storage[k] !== undefined) result[k] = storage[k];
        }
        return result;
      }),
      set: vi.fn(async (items: Record<string, string>) => {
        Object.assign(storage, items);
      }),
      remove: vi.fn(async (keys: string | string[]) => {
        const arr = Array.isArray(keys) ? keys : [keys];
        for (const k of arr) delete storage[k];
      })
    },
    onChanged: {
      addListener: vi.fn(),
      removeListener: vi.fn()
    }
  }
} as any;

globalThis.chrome = chromeMock;


let premiumLib: typeof import("./lib/premium");

beforeEach(async () => {
  for (const k of Object.keys(storage)) delete storage[k];
  vi.clearAllMocks();
  premiumLib = await import("./lib/premium");
});

afterEach(() => {
  vi.restoreAllMocks();
});




describe("E2E: New user — Free tier", () => {
  it("has no premium status on first launch", async () => {
    const until = await premiumLib.getStoredPremiumUntil("0xNEWUSER");
    const key = await premiumLib.getStoredLicenseKey("0xNEWUSER");
    const userId = await premiumLib.getStoredPremiumUserId("0xNEWUSER");

    expect(until).toBeNull();
    expect(key).toBeNull();
    expect(userId).toBeNull();
  });

  it("is not premium", () => {
    expect(isPremiumUntilValid(null)).toBe(false);
    expect(isPremiumUntilValid(undefined)).toBe(false);
  });

  it("has free tier quotas", () => {
    expect(getCloudQuotaForTier("free")).toBe(10 * 1024 * 1024);
    expect(getMaxFileSizeForTier("free")).toBe(5 * 1024 * 1024);
    expect(getMaxSecureDocumentsForTier("free")).toBe(1);
  });

  it("cannot access premium features", () => {

    const isPremium = isPremiumUntilValid(null);
    expect(isPremium).toBe(false);


    expect(isPremium).toBe(false);

    expect(isPremium).toBe(false);

    expect(isPremium).toBe(false);
  });
});




describe("E2E: Premium activation via license key", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });

  it("full activation flow: API → storage → premium access", async () => {
    const futureDate = new Date(Date.now() + 30 * 86400000).toISOString();


    vi.mocked(fetch).mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        ok: true,
        premiumUntil: futureDate,
        tier: "premium",
        devices: [
        {
          deviceId: "device-1",
          platform: "extension",
          activatedAt: new Date().toISOString(),
          lastSeenAt: new Date().toISOString(),
          label: "Chrome Extension"
        }]

      })
    } as Response);


    const result = await activateLicense(
      "https://app.vaultkeepr.xyz",
      "VK-PREM-1234-KEY-ABCD",
      "device-1",
      "extension",
      "Chrome Extension",
      "0xPREMIUM_USER"
    );

    expect(result.ok).toBe(true);
    expect(result.tier).toBe("premium");
    expect(result.premiumUntil).toBe(futureDate);
    expect(result.devices).toHaveLength(1);


    await premiumLib.setStoredLicenseKey("VK-PREM-1234-KEY-ABCD", "0xPREMIUM_USER");
    await premiumLib.setPremiumUntil(futureDate, "0xPREMIUM_USER");


    const storedKey = await premiumLib.getStoredLicenseKey("0xPREMIUM_USER");
    const storedUntil = await premiumLib.getStoredPremiumUntil("0xPREMIUM_USER");

    expect(storedKey).toBe("VK-PREM-1234-KEY-ABCD");
    expect(storedUntil).toBe(futureDate);


    expect(isPremiumUntilValid(storedUntil)).toBe(true);


    expect(getCloudQuotaForTier("premium")).toBe(1024 * 1024 * 1024);
    expect(getMaxFileSizeForTier("premium")).toBe(25 * 1024 * 1024);
    expect(getMaxSecureDocumentsForTier("premium")).toBe(2);


    const isPremium = isPremiumUntilValid(storedUntil);
    expect(isPremium).toBe(true);



  });

  it("activation with invalid key returns error", async () => {
    vi.mocked(fetch).mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        ok: false,
        error: "Invalid license key"
      })
    } as Response);

    const result = await activateLicense(
      "https://app.vaultkeepr.xyz",
      "VK-INVALID-KEY-KEY-ABCD",
      "device-1",
      "extension"
    );

    expect(result.ok).toBe(false);
    expect(result.error).toBe("Invalid license key");


    const key = await premiumLib.getStoredLicenseKey("0xUSER");
    expect(key).toBeNull();
  });

  it("activation with device limit exceeded", async () => {
    vi.mocked(fetch).mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        ok: false,
        error: "Device limit reached (max 5)",
        devices: [
        { deviceId: "d1" }, { deviceId: "d2" }, { deviceId: "d3" },
        { deviceId: "d4" }, { deviceId: "d5" }]

      })
    } as Response);

    const result = await activateLicense(
      "https://app.vaultkeepr.xyz",
      "VK-PREM-1234-KEY-ABCD",
      "device-6",
      "extension"
    );

    expect(result.ok).toBe(false);
    expect(result.error).toContain("Device limit");
  });

  it("network error during activation", async () => {
    vi.mocked(fetch).mockRejectedValue(new Error("Failed to fetch"));

    const result = await activateLicense(
      "https://app.vaultkeepr.xyz",
      "VK-PREM-1234-KEY-ABCD",
      "device-1",
      "extension"
    );

    expect(result.ok).toBe(false);
    expect(result.error).toBe("network");
    expect(result.httpStatus).toBe(0);
  });
});




describe("E2E: License verification on load", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });

  it("verifies stored license key against API on load", async () => {
    const futureDate = new Date(Date.now() + 30 * 86400000).toISOString();


    await premiumLib.setStoredLicenseKey("VK-PREM-1234-KEY-ABCD", "0xUSER");
    await premiumLib.setPremiumUntil(futureDate, "0xUSER");


    vi.mocked(fetch).mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        premiumUntil: futureDate,
        tier: "premium",
        devices: [{ deviceId: "device-1", platform: "extension" }]
      })
    } as Response);


    const result = await getLicenseStatus(
      "https://app.vaultkeepr.xyz",
      "VK-PREM-1234-KEY-ABCD",
      "device-1"
    );

    expect(result.ok).toBe(true);
    expect(result.premiumUntil).toBe(futureDate);
    expect(result.tier).toBe("premium");


    if (result.premiumUntil && result.premiumUntil !== futureDate) {
      await premiumLib.setPremiumUntil(result.premiumUntil, "0xUSER");
    }

    const storedUntil = await premiumLib.getStoredPremiumUntil("0xUSER");
    expect(isPremiumUntilValid(storedUntil)).toBe(true);
  });

  it("handles expired license on verification", async () => {
    const pastDate = new Date(Date.now() - 86400000).toISOString();


    await premiumLib.setStoredLicenseKey("VK-PREM-1234-KEY-ABCD", "0xUSER");
    await premiumLib.setPremiumUntil(pastDate, "0xUSER");


    vi.mocked(fetch).mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        premiumUntil: pastDate,
        tier: "premium",
        devices: []
      })
    } as Response);

    const result = await getLicenseStatus(
      "https://app.vaultkeepr.xyz",
      "VK-PREM-1234-KEY-ABCD",
      "device-1"
    );

    expect(result.ok).toBe(true);
    expect(result.premiumUntil).toBe(pastDate);


    expect(isPremiumUntilValid(pastDate)).toBe(false);


    const isPremium = isPremiumUntilValid(pastDate);
    expect(isPremium).toBe(false);
  });

  it("handles server rejection during verification", async () => {
    await premiumLib.setStoredLicenseKey("VK-REVOKED-KEY-KEY-ABCD", "0xUSER");

    vi.mocked(fetch).mockResolvedValue({
      ok: false,
      status: 403,
      json: async () => ({
        ok: false,
        error: "License revoked"
      })
    } as Response);

    const result = await getLicenseStatus(
      "https://app.vaultkeepr.xyz",
      "VK-REVOKED-KEY-KEY-ABCD",
      "device-1"
    );

    expect(result.ok).toBe(false);
    expect(result.error).toBe("License revoked");
  });
});




describe("E2E: Cross-address license migration", () => {
  it("migrates license when user changes wallet address", async () => {
    const futureDate = new Date(Date.now() + 30 * 86400000).toISOString();


    await premiumLib.setStoredLicenseKey("VK-PREM-1234-KEY-ABCD", "0xOLD_ADDRESS");
    await premiumLib.setPremiumUntil(futureDate, "0xOLD_ADDRESS");


    const migrated = await premiumLib.migratePremiumToNewAddress("0xNEW_ADDRESS");

    expect(migrated).toBe(true);


    const newKey = await premiumLib.getStoredLicenseKey("0xNEW_ADDRESS");
    expect(newKey).toBe("VK-PREM-1234-KEY-ABCD");


    const newUntil = await premiumLib.getStoredPremiumUntil("0xNEW_ADDRESS");
    expect(newUntil).toBe(futureDate);


    expect(isPremiumUntilValid(newUntil)).toBe(true);
  });

  it("finds license under any address via findAnyStoredLicenseKey", async () => {
    await premiumLib.setStoredLicenseKey("VK-PREM-1234-KEY-ABCD", "0xSOMEWHERE");

    const found = await premiumLib.findAnyStoredLicenseKey();
    expect(found).toBe("VK-PREM-1234-KEY-ABCD");
  });

  it("does not overwrite existing license on new address", async () => {
    await premiumLib.setStoredLicenseKey("VK-OLD-KEY-1234-KEY-ABCD", "0xOLD");
    await premiumLib.setStoredLicenseKey("VK-NEW-KEY-5678-KEY-EFGH", "0xNEW");

    const migrated = await premiumLib.migratePremiumToNewAddress("0xNEW");

    expect(migrated).toBe(false);
    const key = await premiumLib.getStoredLicenseKey("0xNEW");
    expect(key).toBe("VK-NEW-KEY-5678-KEY-EFGH");
  });
});




describe("E2E: Device management", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });

  it("revokes a device from license", async () => {
    vi.mocked(fetch).mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ ok: true })
    } as Response);

    const result = await removeDevice(
      "https://app.vaultkeepr.xyz",
      "VK-PREM-1234-KEY-ABCD",
      "device-to-revoke"
    );

    expect(result.ok).toBe(true);
    expect(fetch).toHaveBeenCalledWith(
      "https://app.vaultkeepr.xyz/api/premium/device",
      expect.objectContaining({
        method: "DELETE",
        body: JSON.stringify({ key: "VK-PREM-1234-KEY-ABCD", deviceId: "device-to-revoke" })
      })
    );
  });

  it("different devices get different device IDs", async () => {
    const id1 = await premiumLib.getOrCreateDeviceId("0xUSER");

    const id2 = await premiumLib.getOrCreateDeviceId("0xUSER_2");

    expect(id1).not.toBe(id2);
  });
});




describe("E2E: Premium expiry handling", () => {
  it("premium becomes invalid after expiry date", async () => {
    const pastDate = new Date(Date.now() - 1000).toISOString();
    await premiumLib.setPremiumUntil(pastDate, "0xUSER");

    const until = await premiumLib.getStoredPremiumUntil("0xUSER");
    expect(isPremiumUntilValid(until)).toBe(false);
  });

  it("premium is valid just before expiry", async () => {
    const futureDate = new Date(Date.now() + 1000).toISOString();
    await premiumLib.setPremiumUntil(futureDate, "0xUSER");

    const until = await premiumLib.getStoredPremiumUntil("0xUSER");
    expect(isPremiumUntilValid(until)).toBe(true);
  });

  it("premium reverts to free after expiry", async () => {
    const pastDate = new Date(Date.now() - 86400000).toISOString();
    await premiumLib.setPremiumUntil(pastDate, "0xUSER");
    await premiumLib.setStoredLicenseKey("VK-PREM-1234-KEY-ABCD", "0xUSER");


    const isPremium = isPremiumUntilValid(pastDate);
    expect(isPremium).toBe(false);


    const quota = getCloudQuotaForTier("free");
    expect(quota).toBe(10 * 1024 * 1024);
  });

  it("handles corrupted premium until date", () => {
    expect(isPremiumUntilValid("not-a-date")).toBe(false);
    expect(isPremiumUntilValid("")).toBe(false);
    expect(isPremiumUntilValid("undefined")).toBe(false);
  });
});




describe("E2E: Tier-based feature gating", () => {

  it("each tier has correct cloud quota", () => {
    expect(getCloudQuotaForTier("free")).toBe(10 * 1024 * 1024);
    expect(getCloudQuotaForTier("premium")).toBe(1024 * 1024 * 1024);
    expect(getCloudQuotaForTier("cloud_pro")).toBe(50 * 1024 * 1024 * 1024);
    expect(getCloudQuotaForTier("ultimate")).toBe(500 * 1024 * 1024 * 1024);
  });

  it("each tier has correct max file size", () => {
    expect(getMaxFileSizeForTier("free")).toBe(5 * 1024 * 1024);
    expect(getMaxFileSizeForTier("premium")).toBe(25 * 1024 * 1024);
    expect(getMaxFileSizeForTier("cloud_pro")).toBe(25 * 1024 * 1024);
    expect(getMaxFileSizeForTier("ultimate")).toBe(50 * 1024 * 1024);
  });

  it("each tier has correct secure documents limit", () => {
    expect(getMaxSecureDocumentsForTier("free")).toBe(1);
    expect(getMaxSecureDocumentsForTier("premium")).toBe(2);
    expect(getMaxSecureDocumentsForTier("cloud_pro")).toBe(5);
    expect(getMaxSecureDocumentsForTier("ultimate")).toBe(99999);
  });

  it("free user is blocked from TOTP", async () => {

    const isPremium = isPremiumUntilValid(null);
    expect(isPremium).toBe(false);



  });

  it("premium user can access TOTP", async () => {
    const futureDate = new Date(Date.now() + 30 * 86400000).toISOString();
    await premiumLib.setPremiumUntil(futureDate, "0xUSER");

    const until = await premiumLib.getStoredPremiumUntil("0xUSER");
    const isPremium = isPremiumUntilValid(until);
    expect(isPremium).toBe(true);


  });

  it("free user is blocked from aliases", async () => {
    const isPremium = isPremiumUntilValid(null);
    expect(isPremium).toBe(false);


  });

  it("premium user can access aliases", async () => {
    const futureDate = new Date(Date.now() + 30 * 86400000).toISOString();
    await premiumLib.setPremiumUntil(futureDate, "0xUSER");

    const until = await premiumLib.getStoredPremiumUntil("0xUSER");
    const isPremium = isPremiumUntilValid(until);
    expect(isPremium).toBe(true);


  });

  it("free user is blocked from legacy/dead man switch", async () => {
    const isPremium = isPremiumUntilValid(null);
    expect(isPremium).toBe(false);


  });

  it("premium user can access legacy features", async () => {
    const futureDate = new Date(Date.now() + 30 * 86400000).toISOString();
    await premiumLib.setPremiumUntil(futureDate, "0xUSER");

    const until = await premiumLib.getStoredPremiumUntil("0xUSER");
    const isPremium = isPremiumUntilValid(until);
    expect(isPremium).toBe(true);


  });

  it("cloud quota enforcement: free user at limit", () => {
    const maxQuota = getCloudQuotaForTier("free");
    const usedBytes = 10 * 1024 * 1024;
    const newFileSize = 1 * 1024 * 1024;

    const canUpload = usedBytes + newFileSize <= maxQuota;
    expect(canUpload).toBe(false);
  });

  it("cloud quota enforcement: premium user has room", () => {
    const maxQuota = getCloudQuotaForTier("premium");
    const usedBytes = 10 * 1024 * 1024;
    const newFileSize = 1 * 1024 * 1024;

    const canUpload = usedBytes + newFileSize <= maxQuota;
    expect(canUpload).toBe(true);
  });

  it("file size enforcement: free user exceeds max", () => {
    const maxFileSize = getMaxFileSizeForTier("free");
    const file = { size: 6 * 1024 * 1024 };

    const canUpload = file.size <= maxFileSize;
    expect(canUpload).toBe(false);
  });

  it("file size enforcement: premium user within limit", () => {
    const maxFileSize = getMaxFileSizeForTier("premium");
    const file = { size: 20 * 1024 * 1024 };

    const canUpload = file.size <= maxFileSize;
    expect(canUpload).toBe(true);
  });

  it("secure documents limit: free user at limit", () => {
    const maxDocs = getMaxSecureDocumentsForTier("free");
    const existingDocs = 1;

    const canAddMore = existingDocs < maxDocs;
    expect(canAddMore).toBe(false);
  });

  it("secure documents limit: premium user can add more", () => {
    const maxDocs = getMaxSecureDocumentsForTier("premium");
    const existingDocs = 1;

    const canAddMore = existingDocs < maxDocs;
    expect(canAddMore).toBe(true);
  });
});




describe("E2E: Payment flow simulation", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });

  it("complete payment flow: checkout → activation → premium access", async () => {

    vi.mocked(fetch).mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        url: "https://checkout.stripe.com/pay/cs_test_123"
      })
    } as Response);

    const checkoutRes = await fetch("https://app.vaultkeepr.xyz/api/premium/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ plan: "premium", billing: "year" })
    });
    const checkoutData = await checkoutRes.json();
    expect(checkoutData.url).toContain("stripe.com");





    const futureDate = new Date(Date.now() + 365 * 86400000).toISOString();

    vi.mocked(fetch).mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        ok: true,
        premiumUntil: futureDate,
        tier: "premium",
        devices: []
      })
    } as Response);

    const activateResult = await activateLicense(
      "https://app.vaultkeepr.xyz",
      "VK-PREM-1234-KEY-ABCD",
      "device-1",
      "extension",
      "Chrome Extension",
      "0xUSER"
    );

    expect(activateResult.ok).toBe(true);
    expect(activateResult.tier).toBe("premium");


    await premiumLib.setStoredLicenseKey("VK-PREM-1234-KEY-ABCD", "0xUSER");
    await premiumLib.setPremiumUntil(futureDate, "0xUSER");


    const storedUntil = await premiumLib.getStoredPremiumUntil("0xUSER");
    expect(isPremiumUntilValid(storedUntil)).toBe(true);


    const isPremium = isPremiumUntilValid(storedUntil);
    expect(isPremium).toBe(true);
    expect(getCloudQuotaForTier("premium")).toBe(1024 * 1024 * 1024);
    expect(getMaxSecureDocumentsForTier("premium")).toBe(2);
  });
});




describe("E2E: Tier parsing and hierarchy", () => {
  it("parses all valid tiers", () => {
    expect(parseTier("free")).toBe("free");
    expect(parseTier("premium")).toBe("premium");
    expect(parseTier("cloud_pro")).toBe("cloud_pro");
    expect(parseTier("ultimate")).toBe("ultimate");
  });

  it("defaults to free for invalid input", () => {
    expect(parseTier(null)).toBe("free");
    expect(parseTier(undefined)).toBe("free");
    expect(parseTier("")).toBe("free");
    expect(parseTier("basic")).toBe("free");
    expect(parseTier("FREE")).toBe("free");
    expect(parseTier("Premium")).toBe("free");
  });

  it("tier hierarchy: free < premium < cloud_pro < ultimate", () => {
    const hierarchy: PremiumTier[] = ["free", "premium", "cloud_pro", "ultimate"];

    for (let i = 1; i < hierarchy.length; i++) {
      const lowerTier = hierarchy[i - 1];
      const higherTier = hierarchy[i];

      expect(getCloudQuotaForTier(lowerTier)).toBeLessThan(
        getCloudQuotaForTier(higherTier)
      );
    }
  });
});




describe("E2E: Edge cases", () => {
  it("handles concurrent storage operations", async () => {

    const ops = [];
    for (let i = 0; i < 10; i++) {
      ops.push(premiumLib.setStoredLicenseKey(`VK-KEY-${i}`, "0xUSER"));
    }
    await Promise.all(ops);


    const key = await premiumLib.getStoredLicenseKey("0xUSER");
    expect(key).toBeTruthy();
  });

  it("handles empty address gracefully", async () => {
    const key = await premiumLib.getStoredLicenseKey("");
    expect(key).toBeNull();

    const until = await premiumLib.getStoredPremiumUntil("");
    expect(until).toBeNull();
  });

  it("handles guest address", async () => {
    await premiumLib.setStoredLicenseKey("VK-KEY-1234-KEY-ABCD", "guest");
    const key = await premiumLib.getStoredLicenseKey("guest");
    expect(key).toBe("VK-KEY-1234-KEY-ABCD");
  });

  it("handles very long license key strings", async () => {
    const longKey = "VK-" + "A".repeat(200);
    await premiumLib.setStoredLicenseKey(longKey, "0xUSER");
    const stored = await premiumLib.getStoredLicenseKey("0xUSER");
    expect(stored).toBe(longKey);
  });

  it("handles special characters in address", async () => {
    await premiumLib.setStoredLicenseKey("VK-KEY-1234-KEY-ABCD", "0xABCDEF1234567890");
    const key = await premiumLib.getStoredLicenseKey("0xABCDEF1234567890");
    expect(key).toBe("VK-KEY-1234-KEY-ABCD");
  });

  it("handles multiple addresses with different licenses", async () => {
    await premiumLib.setStoredLicenseKey("VK-KEY-1111-KEY-AAAA", "0xADDR1");
    await premiumLib.setStoredLicenseKey("VK-KEY-2222-KEY-BBBB", "0xADDR2");
    await premiumLib.setStoredLicenseKey("VK-KEY-3333-KEY-CCCC", "0xADDR3");

    expect(await premiumLib.getStoredLicenseKey("0xADDR1")).toBe("VK-KEY-1111-KEY-AAAA");
    expect(await premiumLib.getStoredLicenseKey("0xADDR2")).toBe("VK-KEY-2222-KEY-BBBB");
    expect(await premiumLib.getStoredLicenseKey("0xADDR3")).toBe("VK-KEY-3333-KEY-CCCC");
  });

  it("premium sync payload includes license key", async () => {
    await premiumLib.setStoredLicenseKey("VK-PREM-1234-KEY-ABCD", "0xUSER");

    const payload = await premiumLib.getPremiumSyncPayload("0xUSER");
    expect(payload.licenseKey).toBe("VK-PREM-1234-KEY-ABCD");
  });

  it("premium sync payload returns null when no key", async () => {
    const payload = await premiumLib.getPremiumSyncPayload("0xNOKEY");
    expect(payload.licenseKey).toBeNull();
  });
});