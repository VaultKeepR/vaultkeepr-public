import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const DIR = mkdtempSync(join(tmpdir(), "vk-device-limit-"));
process.env.PREMIUM_STORE_DIR = DIR;

let store: typeof import("./store");

beforeAll(async () => {
  process.env.PREMIUM_STORE_DIR = DIR;
  store = await import("./store");
});

afterAll(() => {
  delete process.env.PREMIUM_STORE_DIR;
  rmSync(DIR, { recursive: true, force: true });
});

describe("limite d'appareils d'une licence", () => {
  it("refuse un quatrième appareil au lieu d'évincer le plus ancien", () => {
    const licenseKey = "VK-TEST-KEY-0001";
    store.getLicenseKeysStore().set(licenseKey, {
      premiumUntil: "2099-01-01T00:00:00.000Z",
      email: "test@example.com",
      tier: "premium",
      createdAt: new Date().toISOString(),
      devices: []
    });
    expect(store.addDeviceToLicense(licenseKey, "dev-1", "web").ok).toBe(true);
    expect(store.addDeviceToLicense(licenseKey, "dev-2", "ios").ok).toBe(true);
    expect(store.addDeviceToLicense(licenseKey, "dev-3", "android").ok).toBe(true);
    const refused = store.addDeviceToLicense(licenseKey, "dev-4", "extension");
    expect(refused).toEqual({ ok: false, error: "max_devices" });
    expect(store.findLicenseByKey(licenseKey)?.record.devices?.map((d) => d.deviceId)).toEqual([
      "dev-1", "dev-2", "dev-3"
    ]);
  });

  it("laisse un appareil déjà activé se réactiver", () => {
    const licenseKey = "VK-TEST-KEY-0002";
    store.getLicenseKeysStore().set(licenseKey, {
      premiumUntil: "2099-01-01T00:00:00.000Z",
      email: "test@example.com",
      tier: "premium",
      createdAt: new Date().toISOString(),
      devices: [
        { deviceId: "a", platform: "web", activatedAt: "2026-01-01T00:00:00.000Z", lastSeenAt: "2026-01-01T00:00:00.000Z" },
        { deviceId: "b", platform: "web", activatedAt: "2026-01-01T00:00:00.000Z", lastSeenAt: "2026-01-01T00:00:00.000Z" },
        { deviceId: "c", platform: "web", activatedAt: "2026-01-01T00:00:00.000Z", lastSeenAt: "2026-01-01T00:00:00.000Z" }
      ]
    });
    expect(store.addDeviceToLicense(licenseKey, "a", "web").ok).toBe(true);
    expect(store.addDeviceToLicense(licenseKey, "d", "web").ok).toBe(false);
  });
});
