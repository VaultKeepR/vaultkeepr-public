import { describe, expect, it } from "vitest";
import { isEvergreenRecord, mapMetaExpiry, parseShareUrl } from "@/app/vault/screens/SharePanel";

const DAY_MS = 24 * 60 * 60 * 1000;

describe("parseShareUrl", () => {
  it("splits a share url into shareId, keyHex and a fragment-free display url", () => {
    const url = "https://cloud.vaultkeepr.xyz/s/abc-123#deadbeef00";
    expect(parseShareUrl(url)).toEqual({
      shareId: "abc-123",
      keyHex: "deadbeef00",
      displayUrl: "https://cloud.vaultkeepr.xyz/s/abc-123"
    });
  });

  it("returns null when the fragment is missing", () => {
    expect(parseShareUrl("https://cloud.vaultkeepr.xyz/s/abc-123")).toBeNull();
  });

  it("returns null when the key fragment is empty", () => {
    expect(parseShareUrl("https://cloud.vaultkeepr.xyz/s/abc-123#")).toBeNull();
  });

  it("returns null when the /s/ path marker is missing", () => {
    expect(parseShareUrl("https://cloud.vaultkeepr.xyz/other/abc-123#deadbeef")).toBeNull();
  });

  it("returns null when the shareId segment is empty", () => {
    expect(parseShareUrl("https://cloud.vaultkeepr.xyz/s/#deadbeef")).toBeNull();
  });

  it("keeps everything before the fragment in the display url", () => {
    const parsed = parseShareUrl("https://cloud.vaultkeepr.xyz/s/id?x=1#aabbcc");
    expect(parsed?.displayUrl).toBe("https://cloud.vaultkeepr.xyz/s/id?x=1");
    expect(parsed?.shareId).toBe("id?x=1");
  });
});

describe("isEvergreenRecord", () => {
  it("flags the registry evergreen sentinel", () => {
    expect(isEvergreenRecord(0)).toBe(true);
  });

  it("flags dated registry records as non evergreen", () => {
    expect(isEvergreenRecord(Date.now() + DAY_MS)).toBe(false);
  });
});

describe("mapMetaExpiry", () => {
  const now = 1_000_000_000_000;

  it("maps a far future server expiry to the evergreen sentinel", () => {
    const farFuture = now + 100 * 365 * DAY_MS;
    expect(mapMetaExpiry(farFuture, now)).toBe(0);
  });

  it("keeps server expiries within the display threshold", () => {
    const soon = now + 7 * DAY_MS;
    expect(mapMetaExpiry(soon, now)).toBe(soon);
  });

  it("keeps an expiry exactly at the threshold boundary", () => {
    const boundary = now + 365 * DAY_MS;
    expect(mapMetaExpiry(boundary, now)).toBe(boundary);
  });

  it("keeps past expiries untouched", () => {
    const past = now - DAY_MS;
    expect(mapMetaExpiry(past, now)).toBe(past);
  });
});