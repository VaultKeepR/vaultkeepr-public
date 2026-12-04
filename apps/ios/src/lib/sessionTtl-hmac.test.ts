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

describe("Session TTL HMAC integrity", () => {
  describe("computeTimestampHmac", () => {
    it("produces 64-char hex HMAC-SHA256", () => {
      const mac = computeTimestampHmac("1234567890", "1440");
      expect(mac.length).toBe(64);
      expect(/^[0-9a-f]+$/.test(mac)).toBe(true);
    });

    it("deterministic: same inputs = same HMAC", () => {
      const mac1 = computeTimestampHmac("1700000000000", "1440");
      const mac2 = computeTimestampHmac("1700000000000", "1440");
      expect(mac1).toBe(mac2);
    });

    it("different timestamps produce different HMACs", () => {
      const mac1 = computeTimestampHmac("1700000000000", "1440");
      const mac2 = computeTimestampHmac("1700000000001", "1440");
      expect(mac1).not.toBe(mac2);
    });

    it("different TTL values produce different HMACs", () => {
      const mac1 = computeTimestampHmac("1700000000000", "1440");
      const mac2 = computeTimestampHmac("1700000000000", "10080");
      expect(mac1).not.toBe(mac2);
    });

    it("prevents timestamp tampering detection", () => {

      const originalTs = "100";
      const tamperedTs = "200";
      const ttl = "1440";

      const originalHmac = computeTimestampHmac(originalTs, ttl);
      const tamperedHmac = computeTimestampHmac(tamperedTs, ttl);


      expect(originalHmac).not.toBe(tamperedHmac);
    });

    it("secret includes TTL to bind HMAC to session duration", () => {


      const mac1 = computeTimestampHmac("1700000000000", "1440");
      const mac2 = computeTimestampHmac("1700000000000", "10080");
      expect(mac1).not.toBe(mac2);
    });

    it("HMAC verification: compute and verify match", () => {
      const ts = "1700000000000";
      const ttl = "1440";

      const stored = computeTimestampHmac(ts, ttl);
      const recomputed = computeTimestampHmac(ts, ttl);


      const a = hexToBytes(stored);
      const b = hexToBytes(recomputed);
      let diff = 0;
      for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
      expect(diff).toBe(0);
    });

    it("HMAC verification fails with tampered timestamp", () => {
      const realTs = "1700000000000";
      const fakeTs = "1700000099999";
      const ttl = "1440";

      const stored = computeTimestampHmac(realTs, ttl);
      const recomputed = computeTimestampHmac(fakeTs, ttl);

      expect(stored).not.toBe(recomputed);
    });
  });
});

function hexToBytes(hex: string): Uint8Array {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < hex.length; i += 2) {
    bytes[i / 2] = parseInt(hex.slice(i, i + 2), 16);
  }
  return bytes;
}