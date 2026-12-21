import { describe, expect, it } from "vitest";
import { flashElapsed } from "../../../app/vault/screens/useCopyFlash";

describe("flashElapsed", () => {
  it("keeps the flash while the window is still open", () => {
    expect(flashElapsed(0, 0, 1500)).toBe(false);
    expect(flashElapsed(1_499, 0, 1500)).toBe(false);
    expect(flashElapsed(1_000, 500, 1500)).toBe(false);
  });

  it("expires the flash at and after the boundary", () => {
    expect(flashElapsed(1_500, 0, 1_500)).toBe(true);
    expect(flashElapsed(1_501, 0, 1_500)).toBe(true);
    expect(flashElapsed(10_000, 500, 1_500)).toBe(true);
  });

  it("treats a zero-length window as elapsed on arrival", () => {
    expect(flashElapsed(0, 0, 0)).toBe(true);
    expect(flashElapsed(1_000, 1_000, 0)).toBe(true);
  });

  it("keeps the flash when the clock runs behind the flash start", () => {
    expect(flashElapsed(10, 100, 0)).toBe(false);
    expect(flashElapsed(100, 1_500, 1_500)).toBe(false);
  });

  it("survives large windows and far timestamps without drift", () => {
    const start = 1_800_000_000_000;
    expect(flashElapsed(start + 1_499, start, 1_500)).toBe(false);
    expect(flashElapsed(start + 1_500, start, 1_500)).toBe(true);
  });
});
