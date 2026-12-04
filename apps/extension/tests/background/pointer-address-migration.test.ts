import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

const { migrateMock } = vi.hoisted(() => ({ migrateMock: vi.fn() }));

const OWNER = "0x3b32000000000000000000000000000000000321";
const SA = "0xc8eb00000000000000000000000000000000a544";
const COMMITTED = "c3".repeat(32);

vi.mock("@vaultkeepr/smart-account", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@vaultkeepr/smart-account")>()),
  KEYED_MIGRATION_ENABLED: true,
  migrateKeyedPointer: migrateMock,
  computeSmartAccountAddress: async () => SA
}));

vi.mock("@vaultkeepr/core", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@vaultkeepr/core")>()),
  getHiddenWalletFromSecretKey: async () => ({
    address: OWNER,
    signMessage: async () => "0xsig"
  })
}));

import { installChromeMock, resetChromeMock, type MockChrome } from "../helpers/chrome-mock.js";
import { cacheSecretKeyInSession } from "../../background-src/storage.js";
import {
  ensureKeyedPointerMigrated,
  getPointerMarker,
  resolvePointerAddress
} from "../../background-src/pointer-address.js";

let mock: MockChrome;

beforeEach(() => {
  mock = installChromeMock();
  resetChromeMock(mock);
  migrateMock.mockReset();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("keyed migration trigger, flag on", () => {
  it("runs with the key in session, and records the marker when the pointer is moved", async () => {
    migrateMock.mockResolvedValue("moved");
    await cacheSecretKeyInSession(COMMITTED);
    await ensureKeyedPointerMigrated(OWNER, "https://app.test");
    expect(migrateMock).toHaveBeenCalledTimes(1);
    expect(await getPointerMarker(OWNER)).toBe(SA.toLowerCase());
    expect(await resolvePointerAddress(OWNER)).toBe(SA.toLowerCase());
  });

  it("does not run again once the marker exists", async () => {
    migrateMock.mockResolvedValue("moved");
    await cacheSecretKeyInSession(COMMITTED);
    await ensureKeyedPointerMigrated(OWNER, "https://app.test");
    await ensureKeyedPointerMigrated(OWNER, "https://app.test");
    expect(migrateMock).toHaveBeenCalledTimes(1);
  });

  it("keeps the legacy pointer on a conflict", async () => {
    migrateMock.mockResolvedValue("conflict");
    await cacheSecretKeyInSession(COMMITTED);
    await ensureKeyedPointerMigrated(OWNER, "https://app.test");
    expect(await getPointerMarker(OWNER)).toBeNull();
    expect(await resolvePointerAddress(OWNER)).toBe(OWNER.toLowerCase());
  });

  it("does nothing without a key in session (key-less device)", async () => {
    await ensureKeyedPointerMigrated(OWNER, "https://app.test");
    expect(migrateMock).not.toHaveBeenCalled();
    expect(await getPointerMarker(OWNER)).toBeNull();
  });

  it("keeps the legacy pointer when the migration throws, and does not throw", async () => {
    migrateMock.mockRejectedValue(new Error("network"));
    await cacheSecretKeyInSession(COMMITTED);
    await expect(ensureKeyedPointerMigrated(OWNER, "https://app.test")).resolves.toBeUndefined();
    expect(await getPointerMarker(OWNER)).toBeNull();
  });
});
