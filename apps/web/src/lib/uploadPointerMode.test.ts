import { describe, it, expect } from "vitest";
import { uploadWritesPointer } from "./uploadPointerMode";

describe("uploadWritesPointer", () => {
  it("keeps the legacy behaviour when the flag is absent", () => {
    expect(uploadWritesPointer({})).toBe(true);
  });

  it("writes the pointer when the flag is true", () => {
    expect(uploadWritesPointer({ pointerWrite: true })).toBe(true);
  });

  it("skips the pointer only for the boolean false", () => {
    expect(uploadWritesPointer({ pointerWrite: false })).toBe(false);
    expect(uploadWritesPointer({ pointerWrite: "false" })).toBe(true);
    expect(uploadWritesPointer({ pointerWrite: 0 })).toBe(true);
  });
});
