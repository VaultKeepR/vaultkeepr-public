import { describe, it, expect } from "vitest";
import { makeRoomForDevice } from "./device-slots";

describe("makeRoomForDevice", () => {
  it("retire l'appareil vu le moins récemment", () => {
    const devices = [
      { deviceId: "a", lastSeenAt: "2026-07-01T00:00:00Z" },
      { deviceId: "b", lastSeenAt: "2026-10-01T00:00:00Z" },
      { deviceId: "c", lastSeenAt: "2026-09-01T00:00:00Z" },
    ];
    expect(makeRoomForDevice(devices, 3).map((d) => d.deviceId)).toEqual(["b", "c"]);
  });

  it("laisse une place libre pour le nouvel appareil", () => {
    expect(makeRoomForDevice([{ deviceId: "x", lastSeenAt: "2026-01-01T00:00:00Z" }], 1)).toEqual([]);
  });
});
