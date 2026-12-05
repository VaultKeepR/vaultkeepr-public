import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { resolve } from "path";

function readFile(relPath: string): string {
  return readFileSync(resolve(import.meta.dirname, relPath), "utf-8");
}

describe("App — Android branded splash (source analysis)", () => {
  const src = readFile("../App.tsx");

  it("shows the iOS branded launch image while the providers lazy-load", () => {
    expect(src).toContain("ImageBackground");
    expect(src).toContain("splash-bg.png");
    expect(src).toContain('"cover"');
  });

  it("keeps the native splash hidden once the first frame is up", () => {
    expect(src).toContain("hideAsync");
  });

  it("does not stack a spinner over the branded image", () => {
    expect(src).not.toContain("ActivityIndicator");
  });
});