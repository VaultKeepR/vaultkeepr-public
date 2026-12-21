import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { FRENCH_TARGETS } from "@/components/blog/ReadInFrench";

// `/fr/blog/*` answers 308 to the English path, so an article link to a French
// article would redirect instead of landing on a 200 (SEO audit 2026-12-13,
// P1.2/P2.1). Every target of the block must therefore be a real French route.
describe("FRENCH_TARGETS", () => {
  const appDir = join(process.cwd(), "src", "app");

  it("points only at existing French routes", () => {
    expect(FRENCH_TARGETS.length).toBeGreaterThanOrEqual(5);
    for (const target of FRENCH_TARGETS) {
      expect(target.href.startsWith("/fr"), target.href).toBe(true);
      const routePath = target.href.replace(/^\//, "");
      const candidates = [
        join(appDir, routePath, "page.tsx"),
        join(appDir, routePath, "page.ts")
      ];
      expect(
        candidates.some((candidate) => existsSync(candidate)),
        `${target.href} has no page`
      ).toBe(true);
    }
  });

  it("never links a /fr/blog URL", () => {
    for (const target of FRENCH_TARGETS) {
      expect(target.href.startsWith("/fr/blog")).toBe(false);
    }
  });
});
