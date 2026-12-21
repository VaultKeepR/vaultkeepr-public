import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getTOTPCode, getTOTPRemainingSeconds } from "@vaultkeepr/core";
import { totpTick } from "../../../app/vault/screens/useTOTP";

const RFC_SECRET = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";
const RAW_SECRET = "JBSWY3DPEHPK3PXP";

beforeEach(() => {
  vi.useFakeTimers({ now: 1_700_000_000_000 });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("totpTick", () => {
  it("returns null code and zero remaining for missing or blank secrets", () => {
    expect(totpTick(undefined, undefined, 1000)).toEqual({ code: null, remaining: 0 });
    expect(totpTick("", "SHA-1", 1000)).toEqual({ code: null, remaining: 0 });
    expect(totpTick("   ", undefined, 1000)).toEqual({ code: null, remaining: 0 });
  });

  it("returns null code for unparseable otpauth uris without throwing", () => {
    expect(totpTick("otpauth://totp/test", undefined, 1000).code).toBeNull();
    expect(totpTick("otpauth://hotp/test?secret=JBSWY3DPEHPK3PXP", undefined, 1000).code).toBeNull();
    expect(totpTick("otpauth://totp/test?secret=", undefined, 1000).code).toBeNull();
  });

  it("never throws for garbage secrets", () => {
    expect(() => totpTick("@@@@", undefined, 5)).not.toThrow();
    expect(() => totpTick("otpauth://totp/%%%?", undefined, 5)).not.toThrow();
  });

  it("computes remaining from injected nowSeconds mirroring core formula", () => {
    expect(totpTick(RAW_SECRET, undefined, 59).remaining).toBe(1);
    expect(totpTick(RAW_SECRET, undefined, 60).remaining).toBe(30);
    expect(totpTick(RAW_SECRET, undefined, 1000).remaining).toBe(20);
    const now = Math.floor(Date.now() / 1000);
    expect(totpTick(RAW_SECRET, undefined, now).remaining).toBe(getTOTPRemainingSeconds());
  });

  it("generates the RFC 6238 vector for the injected instant and matches core", () => {
    vi.setSystemTime(59_000);
    expect(totpTick(RFC_SECRET, undefined, 59).code).toBe("287082");
    expect(totpTick(RFC_SECRET, undefined, 59).code).toBe(getTOTPCode(RFC_SECRET));
    expect(totpTick(RFC_SECRET, undefined, 59).remaining).toBe(1);
    vi.setSystemTime(1_111_111_109_000);
    expect(totpTick(RFC_SECRET, undefined, 1_111_111_109).code).toBe("081804");
    expect(totpTick(RFC_SECRET, undefined, 1_111_111_109).code).toBe(getTOTPCode(RFC_SECRET));
  });

  it("uses the raw secret with the totpAlgorithm fallback", () => {
    const now = 1_700_000_000;
    expect(totpTick(RAW_SECRET, undefined, now).code).toBe(getTOTPCode(RAW_SECRET, "SHA-1"));
    expect(totpTick(RAW_SECRET, undefined, now).code).toBe(totpTick(RAW_SECRET, "SHA-1", now).code);
    expect(totpTick(RAW_SECRET, "SHA-256", now).code).toBe(getTOTPCode(RAW_SECRET, "SHA-256"));
    expect(totpTick(RAW_SECRET, "SHA-512", now).code).toBe(getTOTPCode(RAW_SECRET, "SHA-512"));
  });

  it("honors otpauth algorithm digits and period over the fallback", () => {
    const uri =
      "otpauth://totp/GitHub:ada@example.com?secret=JBSWY3DPEHPK3PXP&algorithm=SHA256&digits=8&period=60";
    const tick = totpTick(uri, "SHA-1", 90);
    expect(tick.code).toBe(getTOTPCode(RAW_SECRET, "SHA-256", 8, 60));
    expect(tick.code).toHaveLength(8);
    expect(tick.remaining).toBe(30);
    expect(tick.remaining).toBe(60 - (90 % 60));
  });

  it("trims whitespace and parses otpauth uris with surrounding whitespace", () => {
    const now = 1_700_000_000;
    expect(totpTick(`  ${RAW_SECRET}  `, undefined, now).code).toBe(
      totpTick(RAW_SECRET, undefined, now).code
    );
    expect(totpTick(` otpauth://totp/test?secret=${RAW_SECRET} `, undefined, 1000).code).toBe(
      totpTick(`otpauth://totp/test?secret=${RAW_SECRET}`, undefined, 1000).code
    );
  });

  it("is deterministic for identical inputs", () => {
    const uri = `otpauth://totp/test?secret=${RAW_SECRET}`;
    expect(totpTick(uri, undefined, 1234)).toEqual(totpTick(uri, undefined, 1234));
    expect(totpTick(RAW_SECRET, "SHA-256", 1234)).toEqual(totpTick(RAW_SECRET, "SHA-256", 1234));
    expect(totpTick(undefined, undefined, 1234)).toEqual(totpTick(undefined, undefined, 1234));
  });
});
