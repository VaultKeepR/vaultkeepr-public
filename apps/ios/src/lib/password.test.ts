import { describe, it, expect, vi } from "vitest";

vi.mock("@vaultkeepr/core", () => ({
  generatePassphrase: () => "correct horse battery staple"
}));

import { generatePassword, randomBelow } from "./password";

describe("generatePassword", () => {
  it("generates password with default length 20", () => {
    const pw = generatePassword();
    expect(pw).toHaveLength(20);
  });

  it("generates password with custom length", () => {
    const pw = generatePassword({ length: 32 });
    expect(pw).toHaveLength(32);
  });

  it("generates password with length 8", () => {
    const pw = generatePassword({ length: 8 });
    expect(pw).toHaveLength(8);
  });

  it("includes uppercase when enabled", () => {
    const pw = generatePassword({ upper: true, lower: false, numbers: false, symbols: false, length: 50 });
    expect(pw).toMatch(/[A-Z]/);
  });

  it("includes lowercase when enabled", () => {
    const pw = generatePassword({ upper: false, lower: true, numbers: false, symbols: false, length: 50 });
    expect(pw).toMatch(/[a-z]/);
  });

  it("includes numbers when enabled", () => {
    const pw = generatePassword({ upper: false, lower: false, numbers: true, symbols: false, length: 50 });
    expect(pw).toMatch(/[0-9]/);
  });

  it("includes symbols when enabled", () => {
    const pw = generatePassword({ upper: false, lower: false, numbers: false, symbols: true, length: 50 });
    expect(pw).toMatch(/[!@#$%&*+=?-]/);
  });

  it("falls back to lowercase+numbers when all charsets disabled", () => {
    const pw = generatePassword({ upper: false, lower: false, numbers: false, symbols: false, length: 50 });
    expect(pw).toMatch(/[a-z0-9]/);
  });

  it("all generated passwords are unique", () => {
    const passwords = new Set(Array.from({ length: 20 }, () => generatePassword()));
    expect(passwords.size).toBe(20);
  });

  it("respects guaranteed character inclusion (at least one of each enabled type)", () => {
    const pw = generatePassword({ length: 4, upper: true, lower: true, numbers: true, symbols: true });
    expect(pw).toMatch(/[A-Z]/);
    expect(pw).toMatch(/[a-z]/);
    expect(pw).toMatch(/[0-9]/);
    expect(pw).toMatch(/[!@#$%&*+=?-]/);
  });
});

describe("randomBelow (rejection sampling, no modulo bias)", () => {
  function withBytes(sequence: number[], run: () => void): void {
    let i = 0;
    const spy = vi
      .spyOn(globalThis.crypto, "getRandomValues")
      .mockImplementation(<T extends ArrayBufferView | null>(buf: T): T => {
        if (buf) (buf as unknown as Uint8Array)[0] = sequence[Math.min(i++, sequence.length - 1)];
        return buf;
      });
    try {
      run();
    } finally {
      spy.mockRestore();
    }
  }

  it("returns the value of the first accepted byte", () => {
    withBytes([7], () => expect(randomBelow(10)).toBe(7));
  });

  it("discards bytes at or above the largest multiple of bound below 256", () => {
    // bound 10 -> limit 250: 250..255 are rejected, 9 is accepted.
    withBytes([250, 255, 9], () => expect(randomBelow(10)).toBe(9));
  });

  it("keeps the top of the accepted range reachable", () => {
    withBytes([249], () => expect(randomBelow(10)).toBe(9));
  });

  it("covers every value exactly once for bound 62 over one full byte cycle", () => {
    // 256 = 4 * 62 + 8, so bytes 0..247 are accepted and map onto 0..61 evenly.
    const limit = 256 - (256 % 62);
    const seen: number[] = [];
    for (let b = 0; b < limit; b++) {
      withBytes([b], () => seen.push(randomBelow(62)));
    }
    expect(new Set(seen).size).toBe(62);
    expect(seen.filter((v) => v === 0)).toHaveLength(4);
  });

  it("rejects bounds outside [1, 256]", () => {
    expect(() => randomBelow(0)).toThrow(RangeError);
    expect(() => randomBelow(-1)).toThrow(RangeError);
    expect(() => randomBelow(257)).toThrow(RangeError);
    expect(() => randomBelow(2.5)).toThrow(RangeError);
  });
});
