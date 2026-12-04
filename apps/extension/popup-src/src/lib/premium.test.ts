import { describe, it, expect, vi, beforeEach } from "vitest";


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
    }
  }
} as any;


globalThis.chrome = chromeMock;


let mod: typeof import("./premium");

beforeEach(async () => {

  for (const k of Object.keys(storage)) delete storage[k];
  vi.clearAllMocks();


  mod = await import("./premium");
});




describe("isPremiumUntilValid (lib)", () => {
  it("returns false for null", () => {
    expect(mod.isPremiumUntilValid(null)).toBe(false);
  });

  it("returns false for undefined", () => {
    expect(mod.isPremiumUntilValid(undefined)).toBe(false);
  });

  it("returns false for empty string", () => {
    expect(mod.isPremiumUntilValid("")).toBe(false);
  });

  it("returns true for future date", () => {
    const future = new Date(Date.now() + 86400000).toISOString();
    expect(mod.isPremiumUntilValid(future)).toBe(true);
  });

  it("returns false for past date", () => {
    const past = new Date(Date.now() - 86400000).toISOString();
    expect(mod.isPremiumUntilValid(past)).toBe(false);
  });
});




describe("getOrCreateDeviceId", () => {
  it("creates a new device ID when none exists", async () => {
    const id = await mod.getOrCreateDeviceId("0xABC");
    expect(id).toBeTruthy();
    expect(typeof id).toBe("string");
    expect(id.length).toBeGreaterThan(0);
  });

  it("returns the same device ID on subsequent calls", async () => {
    const id1 = await mod.getOrCreateDeviceId("0xABC");
    const id2 = await mod.getOrCreateDeviceId("0xABC");
    expect(id1).toBe(id2);
  });

  it("creates different IDs for different addresses", async () => {
    const id1 = await mod.getOrCreateDeviceId("0xABC");
    const id2 = await mod.getOrCreateDeviceId("0xDEF");
    expect(id1).not.toBe(id2);
  });

  it("migrates global device ID to scoped key", async () => {

    storage["vaultKeeperDeviceId"] = "legacy-global-id";

    const id = await mod.getOrCreateDeviceId("0xABC");
    expect(id).toBe("legacy-global-id");

    expect(storage["vaultKeeperDeviceId"]).toBeUndefined();

    expect(storage["vaultKeeperDeviceId_0xabc"]).toBe("legacy-global-id");
  });

  it("falls back to UUID when no global or scoped ID exists", async () => {
    const id = await mod.getOrCreateDeviceId("0xABC");

    expect(id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
    );
  });
});




describe("getStoredLicenseKey", () => {
  it("returns null when no key is stored", async () => {
    const key = await mod.getStoredLicenseKey("0xABC");
    expect(key).toBeNull();
  });

  it("returns stored key for address", async () => {
    await mod.setStoredLicenseKey("VK-KEY-1234-KEY-ABCD", "0xABC");
    const key = await mod.getStoredLicenseKey("0xABC");
    expect(key).toBe("VK-KEY-1234-KEY-ABCD");
  });

  it("returns null for different address", async () => {
    await mod.setStoredLicenseKey("VK-KEY-1234-KEY-ABCD", "0xABC");
    const key = await mod.getStoredLicenseKey("0xDEF");
    expect(key).toBeNull();
  });

  it("returns null when key is set to null", async () => {
    await mod.setStoredLicenseKey("VK-KEY", "0xABC");
    await mod.setStoredLicenseKey(null, "0xABC");
    const key = await mod.getStoredLicenseKey("0xABC");
    expect(key).toBeNull();
  });
});

describe("setStoredLicenseKey", () => {
  it("stores key scoped to address", async () => {
    await mod.setStoredLicenseKey("VK-KEY-1234-KEY-ABCD", "0xABC");
    expect(storage["vaultKeeperLicenseKey_0xabc"]).toBe("VK-KEY-1234-KEY-ABCD");
  });

  it("lowercases address for scoping", async () => {
    await mod.setStoredLicenseKey("VK-KEY", "0xABC");
    expect(storage["vaultKeeperLicenseKey_0xabc"]).toBe("VK-KEY");
    expect(storage["vaultKeeperLicenseKey_0xABC"]).toBeUndefined();
  });

  it("removes key when null is passed", async () => {
    storage["vaultKeeperLicenseKey_0xabc"] = "VK-KEY";
    await mod.setStoredLicenseKey(null, "0xABC");
    expect(storage["vaultKeeperLicenseKey_0xabc"]).toBeUndefined();
  });

  it("removes old global key on read", async () => {
    storage["vaultKeeperLicenseKey"] = "old-global-key";
    await mod.getStoredLicenseKey("0xABC");

    expect(storage["vaultKeeperLicenseKey"]).toBeUndefined();
  });
});




describe("getStoredPremiumUntil", () => {
  it("returns null when nothing stored", async () => {
    const until = await mod.getStoredPremiumUntil("0xABC");
    expect(until).toBeNull();
  });

  it("returns stored premium until date", async () => {
    await mod.setPremiumUntil("2027-01-01T00:00:00Z", "0xABC");
    const until = await mod.getStoredPremiumUntil("0xABC");
    expect(until).toBe("2027-01-01T00:00:00Z");
  });
});

describe("setPremiumUntil", () => {
  it("stores premium until scoped to address", async () => {
    await mod.setPremiumUntil("2027-01-01T00:00:00Z", "0xABC");
    expect(storage["vaultKeeperPremiumUntil_0xabc"]).toBe("2027-01-01T00:00:00Z");
  });
});




describe("clearPremium", () => {
  it("removes global storage keys", async () => {
    storage["vaultKeeperPremiumUntil"] = "2027-01-01T00:00:00Z";
    storage["vaultKeeperLicenseKey"] = "VK-GLOBAL-KEY";

    await mod.clearPremium();

    expect(storage["vaultKeeperPremiumUntil"]).toBeUndefined();
    expect(storage["vaultKeeperLicenseKey"]).toBeUndefined();
  });

  it("does NOT remove scoped keys (current implementation)", async () => {
    await mod.setStoredLicenseKey("VK-KEY", "0xABC");
    await mod.setPremiumUntil("2027-01-01T00:00:00Z", "0xABC");

    await mod.clearPremium();


    const key = await mod.getStoredLicenseKey("0xABC");
    expect(key).toBe("VK-KEY");
  });
});




describe("getStoredPremiumUserId", () => {
  it("returns null when nothing stored", async () => {
    const userId = await mod.getStoredPremiumUserId("0xABC");
    expect(userId).toBeNull();
  });

  it("returns stored userId", async () => {
    await mod.setStoredPremiumUserId("0xABCDEF", "0xABC");
    const userId = await mod.getStoredPremiumUserId("0xABC");
    expect(userId).toBe("0xabcdef");
  });

  it("normalizes to lowercase", async () => {
    await mod.setStoredPremiumUserId("0xABCDEF", "0xABC");
    const userId = await mod.getStoredPremiumUserId("0xABC");
    expect(userId).toBe("0xabcdef");
  });

  it("returns null for empty trimmed string", async () => {
    await mod.setStoredPremiumUserId("   ", "0xABC");
    const userId = await mod.getStoredPremiumUserId("0xABC");
    expect(userId).toBeNull();
  });
});

describe("setStoredPremiumUserId", () => {
  it("stores userId normalized to lowercase", async () => {
    await mod.setStoredPremiumUserId("0xABCDEF", "0xABC");
    expect(storage["vaultKeeperPremiumUserId_0xabc"]).toBe("0xabcdef");
  });

  it("removes userId when null is passed", async () => {
    storage["vaultKeeperPremiumUserId_0xabc"] = "0xabcdef";
    await mod.setStoredPremiumUserId(null, "0xABC");
    expect(storage["vaultKeeperPremiumUserId_0xabc"]).toBeUndefined();
  });
});




describe("findAnyStoredLicenseKey", () => {
  it("returns null when no keys exist", async () => {
    const key = await mod.findAnyStoredLicenseKey();
    expect(key).toBeNull();
  });

  it("finds a license key under any address", async () => {
    await mod.setStoredLicenseKey("VK-KEY-1234-KEY-ABCD", "0xABC");
    const key = await mod.findAnyStoredLicenseKey();
    expect(key).toBe("VK-KEY-1234-KEY-ABCD");
  });

  it("finds key from unscoped global key", async () => {
    storage["vaultKeeperLicenseKey"] = "VK-GLOBAL-1234-KEY-ABCD";
    const key = await mod.findAnyStoredLicenseKey();
    expect(key).toBe("VK-GLOBAL-1234-KEY-ABCD");
  });

  it("ignores keys shorter than 5 characters", async () => {
    storage["vaultKeeperLicenseKey_0xabc"] = "short";
    const key = await mod.findAnyStoredLicenseKey();
    expect(key).toBeNull();
  });

  it("finds first key when multiple exist", async () => {
    await mod.setStoredLicenseKey("VK-FIRST-1234-KEY-ABCD", "0xABC");
    await mod.setStoredLicenseKey("VK-SECOND-5678-KEY-EFGH", "0xDEF");
    const key = await mod.findAnyStoredLicenseKey();
    expect(key).toBeTruthy();
    expect(["VK-FIRST-1234-KEY-ABCD", "VK-SECOND-5678-KEY-EFGH"]).toContain(key);
  });
});




describe("migratePremiumToNewAddress", () => {
  it("returns false when no license exists", async () => {
    const result = await mod.migratePremiumToNewAddress("0xNEW");
    expect(result).toBe(false);
  });

  it("migrates license from old address to new", async () => {
    await mod.setStoredLicenseKey("VK-KEY-1234-KEY-ABCD", "0xOLD");
    await mod.setPremiumUntil("2027-01-01T00:00:00Z", "0xOLD");

    const result = await mod.migratePremiumToNewAddress("0xNEW");

    expect(result).toBe(true);

    const newKey = await mod.getStoredLicenseKey("0xNEW");
    expect(newKey).toBe("VK-KEY-1234-KEY-ABCD");

    const newUntil = await mod.getStoredPremiumUntil("0xNEW");
    expect(newUntil).toBe("2027-01-01T00:00:00Z");
  });

  it("does not overwrite existing license on new address", async () => {
    await mod.setStoredLicenseKey("VK-OLD-1234-KEY-ABCD", "0xOLD");
    await mod.setStoredLicenseKey("VK-NEW-5678-KEY-EFGH", "0xNEW");

    const result = await mod.migratePremiumToNewAddress("0xNEW");

    expect(result).toBe(false);

    const newKey = await mod.getStoredLicenseKey("0xNEW");
    expect(newKey).toBe("VK-NEW-5678-KEY-EFGH");
  });

  it("returns false for empty address", async () => {
    await mod.setStoredLicenseKey("VK-KEY-1234-KEY-ABCD", "0xOLD");
    const result = await mod.migratePremiumToNewAddress("");
    expect(result).toBe(false);
  });
});




describe("getPremiumSyncPayload", () => {
  it("returns null licenseKey when nothing stored", async () => {
    const payload = await mod.getPremiumSyncPayload("0xABC");
    expect(payload.licenseKey).toBeNull();
  });

  it("returns license key in payload", async () => {
    await mod.setStoredLicenseKey("VK-KEY-1234-KEY-ABCD", "0xABC");
    const payload = await mod.getPremiumSyncPayload("0xABC");
    expect(payload.licenseKey).toBe("VK-KEY-1234-KEY-ABCD");
  });
});