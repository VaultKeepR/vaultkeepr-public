import { describe, it, expect, beforeEach } from "vitest";
import { installChromeMock, resetChromeMock, type MockChrome } from "../helpers/chrome-mock";

let mock: MockChrome;

beforeEach(() => {
  mock = installChromeMock();
  resetChromeMock(mock);
});

describe("premium.ts — isPremiumUntilValid", () => {
  it("returns false for null/undefined/empty", async () => {
    const { isPremiumUntilValid } = await import("../../popup-src/src/lib/premium");
    expect(isPremiumUntilValid(null)).toBe(false);
    expect(isPremiumUntilValid(undefined)).toBe(false);
    expect(isPremiumUntilValid("")).toBe(false);
  });

  it("returns true for a future date", async () => {
    const { isPremiumUntilValid } = await import("../../popup-src/src/lib/premium");
    const future = new Date(Date.now() + 86400000).toISOString();
    expect(isPremiumUntilValid(future)).toBe(true);
  });

  it("returns false for a past date", async () => {
    const { isPremiumUntilValid } = await import("../../popup-src/src/lib/premium");
    expect(isPremiumUntilValid("2020-01-01T00:00:00Z")).toBe(false);
  });

  it("returns false for invalid date string", async () => {
    const { isPremiumUntilValid } = await import("../../popup-src/src/lib/premium");
    expect(isPremiumUntilValid("not-a-date")).toBe(false);
  });
});

describe("premium.ts — getOrCreateDeviceId", () => {
  it("scopes by address", async () => {
    const { getOrCreateDeviceId } = await import("../../popup-src/src/lib/premium");
    const id1 = await getOrCreateDeviceId("0xABC");
    const id2 = await getOrCreateDeviceId("0xDEF");
    expect(id1).toBeTruthy();
    expect(id2).toBeTruthy();
    expect(id1).not.toBe(id2);
  });

  it("uses 'guest' suffix when no address", async () => {
    const { getOrCreateDeviceId } = await import("../../popup-src/src/lib/premium");
    const id = await getOrCreateDeviceId();
    expect(id).toBeTruthy();
    const stored = await mock.storage.local.get("vaultKeeperDeviceId_guest");
    expect(stored["vaultKeeperDeviceId_guest"]).toBe(id);
  });

  it("normalizes address to lowercase", async () => {
    const { getOrCreateDeviceId } = await import("../../popup-src/src/lib/premium");
    const id1 = await getOrCreateDeviceId("0xABC");
    const id2 = await getOrCreateDeviceId("0xabc");
    expect(id1).toBe(id2);
  });

  it("returns existing ID on second call", async () => {
    const { getOrCreateDeviceId } = await import("../../popup-src/src/lib/premium");
    const id1 = await getOrCreateDeviceId("0xABC");
    const id2 = await getOrCreateDeviceId("0xABC");
    expect(id1).toBe(id2);
  });
});

describe("premium.ts — getStoredLicenseKey / setStoredLicenseKey", () => {
  it("returns null when no key stored", async () => {
    const { getStoredLicenseKey } = await import("../../popup-src/src/lib/premium");
    expect(await getStoredLicenseKey("0xABC")).toBeNull();
  });

  it("stores and retrieves license key scoped by address", async () => {
    const { setStoredLicenseKey, getStoredLicenseKey } = await import("../../popup-src/src/lib/premium");
    await setStoredLicenseKey("LICENSE-123", "0xABC");
    expect(await getStoredLicenseKey("0xABC")).toBe("LICENSE-123");
    expect(await getStoredLicenseKey("0xDEF")).toBeNull();
  });

  it("removes key when null is passed", async () => {
    const { setStoredLicenseKey, getStoredLicenseKey } = await import("../../popup-src/src/lib/premium");
    await setStoredLicenseKey("LICENSE-123", "0xABC");
    await setStoredLicenseKey(null, "0xABC");
    expect(await getStoredLicenseKey("0xABC")).toBeNull();
  });
});

describe("premium.ts — getStoredPremiumUntil / setPremiumUntil", () => {
  it("stores and retrieves premium until date", async () => {
    const { setPremiumUntil, getStoredPremiumUntil } = await import("../../popup-src/src/lib/premium");
    const date = "2030-12-31T23:59:59Z";
    await setPremiumUntil(date, "0xABC");
    expect(await getStoredPremiumUntil("0xABC")).toBe(date);
  });
});

describe("premium.ts — clearPremium", () => {
  it("removes the global (unscoped) storage key and license key", async () => {
    const { setPremiumUntil, setStoredLicenseKey, clearPremium, getStoredPremiumUntil, getStoredLicenseKey } = await import("../../popup-src/src/lib/premium");

    await mock.storage.local.set({ vaultKeeperPremiumUntil: "2030-01-01", vaultKeeperLicenseKey: "KEY" });
    await clearPremium();
    const result = await mock.storage.local.get(["vaultKeeperPremiumUntil", "vaultKeeperLicenseKey"]);
    expect(result["vaultKeeperPremiumUntil"]).toBeUndefined();
    expect(result["vaultKeeperLicenseKey"]).toBeUndefined();
  });
});

describe("premium.ts — getStoredPremiumUserId / setStoredPremiumUserId", () => {
  it("normalizes to lowercase and trims", async () => {
    const { setStoredPremiumUserId, getStoredPremiumUserId } = await import("../../popup-src/src/lib/premium");
    await setStoredPremiumUserId("  USER@Example.COM  ", "0xABC");
    expect(await getStoredPremiumUserId("0xABC")).toBe("user@example.com");
  });

  it("returns null for null input", async () => {
    const { setStoredPremiumUserId, getStoredPremiumUserId } = await import("../../popup-src/src/lib/premium");
    await setStoredPremiumUserId(null, "0xABC");
    expect(await getStoredPremiumUserId("0xABC")).toBeNull();
  });

  it("returns null for empty string after trim", async () => {
    const { setStoredPremiumUserId, getStoredPremiumUserId } = await import("../../popup-src/src/lib/premium");
    await setStoredPremiumUserId("   ", "0xABC");
    expect(await getStoredPremiumUserId("0xABC")).toBeNull();
  });
});

describe("premium.ts — findAnyStoredLicenseKey", () => {
  it("returns null when no keys exist", async () => {
    const { findAnyStoredLicenseKey } = await import("../../popup-src/src/lib/premium");
    expect(await findAnyStoredLicenseKey()).toBeNull();
  });

  it("finds a scoped license key", async () => {
    const { setStoredLicenseKey, findAnyStoredLicenseKey } = await import("../../popup-src/src/lib/premium");
    await setStoredLicenseKey("LONG-KEY-12345", "0xABC");
    expect(await findAnyStoredLicenseKey()).toBe("LONG-KEY-12345");
  });

  it("finds the unscoped global key", async () => {
    const { findAnyStoredLicenseKey } = await import("../../popup-src/src/lib/premium");
    await mock.storage.local.set({ vaultKeeperLicenseKey: "GLOBAL-KEY-12345" });
    expect(await findAnyStoredLicenseKey()).toBe("GLOBAL-KEY-12345");
  });

  it("ignores keys shorter than 5 chars", async () => {
    await mock.storage.local.set({ vaultKeeperLicenseKey_0xabc: "short" });
    const { findAnyStoredLicenseKey } = await import("../../popup-src/src/lib/premium");
    expect(await findAnyStoredLicenseKey()).toBeNull();
  });
});

describe("premium.ts — migratePremiumToNewAddress", () => {
  it("returns false when no old key exists", async () => {
    const { migratePremiumToNewAddress } = await import("../../popup-src/src/lib/premium");
    expect(await migratePremiumToNewAddress("0xNEW")).toBe(false);
  });

  it("migrates key from old address to new", async () => {
    const { setStoredLicenseKey, migratePremiumToNewAddress, getStoredLicenseKey } = await import("../../popup-src/src/lib/premium");
    await setStoredLicenseKey("LICENSE-OLD", "0xOLD");
    const result = await migratePremiumToNewAddress("0xNEW");
    expect(result).toBe(true);
    expect(await getStoredLicenseKey("0xNEW")).toBe("LICENSE-OLD");
  });

  it("returns false when new address already has a key", async () => {
    const { setStoredLicenseKey, migratePremiumToNewAddress } = await import("../../popup-src/src/lib/premium");
    await setStoredLicenseKey("OLD-KEY", "0xOLD");
    await setStoredLicenseKey("NEW-KEY", "0xNEW");
    expect(await migratePremiumToNewAddress("0xNEW")).toBe(false);
  });

  it("migrates premiumUntil along with license key", async () => {
    const { setStoredLicenseKey, setPremiumUntil, migratePremiumToNewAddress, getStoredPremiumUntil } = await import("../../popup-src/src/lib/premium");
    const until = "2030-12-31T23:59:59Z";

    await mock.storage.local.set({
      vaultKeeperLicenseKey_0xold: "LIC-12345",
      vaultKeeperPremiumUntil_0xold: until
    });
    await migratePremiumToNewAddress("0xnew");
    expect(await getStoredPremiumUntil("0xnew")).toBe(until);
  });

  it("returns false with empty address", async () => {
    const { migratePremiumToNewAddress } = await import("../../popup-src/src/lib/premium");
    expect(await migratePremiumToNewAddress("")).toBe(false);
  });
});

describe("premium.ts — getPremiumSyncPayload", () => {
  it("returns license key for address", async () => {
    const { setStoredLicenseKey, getPremiumSyncPayload } = await import("../../popup-src/src/lib/premium");
    await setStoredLicenseKey("SYNC-KEY", "0xABC");
    const payload = await getPremiumSyncPayload("0xABC");
    expect(payload.licenseKey).toBe("SYNC-KEY");
  });

  it("returns null when no key", async () => {
    const { getPremiumSyncPayload } = await import("../../popup-src/src/lib/premium");
    const payload = await getPremiumSyncPayload("0xABC");
    expect(payload.licenseKey).toBeNull();
  });
});