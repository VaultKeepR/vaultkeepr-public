






import { describe, it, expect } from "vitest";
import {
  PAYLOAD_VERSION_V1,
  PAYLOAD_VERSION_V2,
  PAYLOAD_VERSION_V3,
  PAYLOAD_VERSION_V4,
  PAYLOAD_VERSION_V5,
  PAYLOAD_VERSION_CURRENT,
  MOBILE_MIN_PAYLOAD_VERSION,
  MOBILE_MAX_PAYLOAD_VERSION,
  EXTENSION_MIN_PAYLOAD_VERSION,
  EXTENSION_MAX_PAYLOAD_VERSION,
  isCurrentPayloadVersion,
  isAcceptablePayloadVersion,
  MIN_READER_VERSION_HYBRID,
  minReaderVersionFor } from
"./payloadVersion";

describe("payloadVersion — constants", () => {
  it("declares v1..v4 with sequential numbers", () => {
    expect(PAYLOAD_VERSION_V1).toBe(1);
    expect(PAYLOAD_VERSION_V2).toBe(2);
    expect(PAYLOAD_VERSION_V3).toBe(3);
    expect(PAYLOAD_VERSION_V4).toBe(4);
  });

  it("PAYLOAD_VERSION_CURRENT is v4 (current standard)", () => {
    expect(PAYLOAD_VERSION_CURRENT).toBe(PAYLOAD_VERSION_V4);
    expect(PAYLOAD_VERSION_CURRENT).toBe(4);
  });

  it("mobile range is v3..v5 (no v1/v2 support, v5 readable)", () => {
    expect(MOBILE_MIN_PAYLOAD_VERSION).toBe(3);
    expect(MOBILE_MAX_PAYLOAD_VERSION).toBe(5);
  });

  it("extension range is v2..v5 (still reads v2 backups, v5 readable)", () => {
    expect(EXTENSION_MIN_PAYLOAD_VERSION).toBe(2);
    expect(EXTENSION_MAX_PAYLOAD_VERSION).toBe(5);
  });

  it("declares v5 as post-quantum, without making it the write default", () => {
    expect(PAYLOAD_VERSION_V5).toBe(5);
    expect(PAYLOAD_VERSION_CURRENT).toBe(PAYLOAD_VERSION_V4);
  });
});

describe("isCurrentPayloadVersion", () => {
  it("returns true only for v4", () => {
    expect(isCurrentPayloadVersion(PAYLOAD_VERSION_V4)).toBe(true);
    expect(isCurrentPayloadVersion(PAYLOAD_VERSION_V1)).toBe(false);
    expect(isCurrentPayloadVersion(PAYLOAD_VERSION_V2)).toBe(false);
    expect(isCurrentPayloadVersion(PAYLOAD_VERSION_V3)).toBe(false);
    expect(isCurrentPayloadVersion(99)).toBe(false);
    expect(isCurrentPayloadVersion(0)).toBe(false);
  });
});

describe("isAcceptablePayloadVersion", () => {
  it("mobile accepts v3, v4 and v5", () => {
    expect(isAcceptablePayloadVersion(PAYLOAD_VERSION_V3, "mobile")).toBe(true);
    expect(isAcceptablePayloadVersion(PAYLOAD_VERSION_V4, "mobile")).toBe(true);
    expect(isAcceptablePayloadVersion(PAYLOAD_VERSION_V5, "mobile")).toBe(true);
  });

  it("mobile rejects v1 and v2", () => {
    expect(isAcceptablePayloadVersion(PAYLOAD_VERSION_V1, "mobile")).toBe(false);
    expect(isAcceptablePayloadVersion(PAYLOAD_VERSION_V2, "mobile")).toBe(false);
  });

  it("mobile rejects future versions (>= v6)", () => {
    expect(isAcceptablePayloadVersion(6, "mobile")).toBe(false);
    expect(isAcceptablePayloadVersion(99, "mobile")).toBe(false);
  });

  it("extension accepts v2, v3, v4 and v5", () => {
    expect(isAcceptablePayloadVersion(PAYLOAD_VERSION_V2, "extension")).toBe(true);
    expect(isAcceptablePayloadVersion(PAYLOAD_VERSION_V3, "extension")).toBe(true);
    expect(isAcceptablePayloadVersion(PAYLOAD_VERSION_V4, "extension")).toBe(true);
    expect(isAcceptablePayloadVersion(PAYLOAD_VERSION_V5, "extension")).toBe(true);
  });

  it("extension rejects v1 and future versions", () => {
    expect(isAcceptablePayloadVersion(PAYLOAD_VERSION_V1, "extension")).toBe(false);
    expect(isAcceptablePayloadVersion(6, "extension")).toBe(false);
  });
});
describe("payloadVersion — reader floor", () => {
  it("puts a floor only on the hybrid v5 payloads", () => {
    expect(minReaderVersionFor(PAYLOAD_VERSION_V5)).toBe(MIN_READER_VERSION_HYBRID);
    expect(MIN_READER_VERSION_HYBRID).toBe("1.8.13");
  });

  it("exposes no floor for v1..v4: every shipped reader opens them", () => {
    for (const v of [PAYLOAD_VERSION_V1, PAYLOAD_VERSION_V2, PAYLOAD_VERSION_V3, PAYLOAD_VERSION_V4]) {
      expect(minReaderVersionFor(v)).toBeNull();
    }
  });

  it("exposes no floor for versions it does not know", () => {
    for (const v of [0, -1, 6, 99, 4.5, Number.NaN]) {
      expect(minReaderVersionFor(v)).toBeNull();
    }
  });
});
