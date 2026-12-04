import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { hmac } from "@noble/hashes/hmac.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";

const HMAC_SECRET_PREFIX = "vk-session-integrity-v2";

function computeTimestampHmac(timestamp: string, ttlValue: string): string {
  const key = utf8ToBytes(`${HMAC_SECRET_PREFIX}:${ttlValue}`);
  const data = utf8ToBytes(timestamp);
  return bytesToHex(hmac(sha256, key, data));
}


const mockStore: Record<string, string> = {};
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: {
    getItem: vi.fn((key: string) => Promise.resolve(mockStore[key] ?? null)),
    setItem: vi.fn((key: string, value: string) => {mockStore[key] = value;return Promise.resolve();}),
    removeItem: vi.fn((key: string) => {delete mockStore[key];return Promise.resolve();})
  }
}));


vi.mock("openpgp", () => ({
  default: { config: {} },
  config: {}
}));

import {
  markActive,
  markUnlocked,
  isSessionExpired,
  ttlValueToMs,
  getSessionTtlValue,
  setSessionTtlValue,
  SESSION_TTL_OPTIONS } from
"../lib/sessionTtl";

describe("Session TTL mobile lifecycle", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.keys(mockStore).forEach((k) => delete mockStore[k]);
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe("markActive → isSessionExpired lifecycle", () => {
    it("session is not expired immediately after markActive", async () => {
      vi.setSystemTime(new Date("2025-01-01T00:00:00Z"));
      await setSessionTtlValue("1440");
      await markActive();

      vi.setSystemTime(new Date("2025-01-01T00:00:01Z"));
      const expired = await isSessionExpired();
      expect(expired).toBe(false);
    });

    it("session expires after TTL", async () => {
      vi.setSystemTime(new Date("2025-01-01T00:00:00Z"));
      await setSessionTtlValue("60");
      await markActive();

      vi.setSystemTime(new Date("2025-01-01T01:00:01Z"));
      const expired = await isSessionExpired();
      expect(expired).toBe(true);
    });

    it("markUnlocked resets the session timer", async () => {
      vi.setSystemTime(new Date("2025-01-01T00:00:00Z"));
      await setSessionTtlValue("60");
      await markActive();


      vi.setSystemTime(new Date("2025-01-01T00:30:00Z"));
      await markUnlocked();


      vi.setSystemTime(new Date("2025-01-01T01:00:00Z"));
      const expired = await isSessionExpired();
      expect(expired).toBe(false);
    });

    it("lock-on-background (TTL=0) always expires", async () => {
      await setSessionTtlValue("0");
      await markActive();

      const expired = await isSessionExpired();
      expect(expired).toBe(true);
    });

    it("fresh session (never unlocked) is not expired", async () => {

      const expired = await isSessionExpired();
      expect(expired).toBe(false);
    });
  });

  describe("HMAC integrity (anti-tamper)", () => {
    it("valid HMAC matches recomputed HMAC", async () => {
      vi.setSystemTime(new Date("2025-01-01T00:00:00Z"));
      await setSessionTtlValue("1440");
      await markActive();

      const ts = mockStore["vaultkeeper_last_active"];
      const storedHmac = mockStore["vaultkeeper_last_active_hmac"];
      const recomputed = computeTimestampHmac(ts, "1440");

      expect(storedHmac).toBe(recomputed);
    });

    it("tampered timestamp detected (HMAC mismatch)", async () => {
      vi.setSystemTime(new Date("2025-01-01T00:00:00Z"));
      await setSessionTtlValue("1440");
      await markActive();


      const originalTs = mockStore["vaultkeeper_last_active"];
      mockStore["vaultkeeper_last_active"] = "9999999999999";


      const storedHmac = mockStore["vaultkeeper_last_active_hmac"];
      const tamperedHmac = computeTimestampHmac("9999999999999", "1440");
      expect(storedHmac).not.toBe(tamperedHmac);
    });

    it("session forced expired when HMAC is tampered", async () => {
      // Horloge loin dans le futur : neutre toute fuite de lastUnlockTime
      // (grace period 5s) depuis les tests précédents du même fichier.
      vi.setSystemTime(new Date("2030-01-01T00:00:00Z"));
      await setSessionTtlValue("1440");
      await markActive();

      // Tamper le timestamp en gardant une valeur récente (isole la branche
      // HMAC : le TTL 1440min n'est PAS écoulé à +6s).
      const ts = mockStore["vaultkeeper_last_active"];
      const lastDigit = ts.endsWith("0") ? "1" : "0";
      mockStore["vaultkeeper_last_active"] = ts.slice(0, -1) + lastDigit;

      vi.setSystemTime(new Date("2030-01-01T00:00:06Z"));
      const expired = await isSessionExpired();
      expect(expired).toBe(true);
    });
  });

  describe("TTL value conversion", () => {
    it("0 → 0ms (lock on background)", () => {
      expect(ttlValueToMs("0")).toBe(0);
    });

    it("60 → 3600000ms (1 hour)", () => {
      expect(ttlValueToMs("60")).toBe(3600000);
    });

    it("1440 → 86400000ms (24 hours)", () => {
      expect(ttlValueToMs("1440")).toBe(86400000);
    });

    it("10080 → 604800000ms (7 days)", () => {
      expect(ttlValueToMs("10080")).toBe(604800000);
    });

    it("unknown value defaults to 24h", () => {
      expect(ttlValueToMs("99999")).toBe(24 * 60 * 60 * 1000);
    });
  });

  describe("Deprecated TTL migration", () => {
    it("43200 (30 days) silently migrates to 10080 (7 days)", async () => {
      mockStore["vaultkeeper_session_ttl"] = "43200";
      const val = await getSessionTtlValue();
      expect(val).toBe("10080");
    });

    it("valid TTL values are not migrated", async () => {
      mockStore["vaultkeeper_session_ttl"] = "1440";
      const val = await getSessionTtlValue();
      expect(val).toBe("1440");
    });
  });
});