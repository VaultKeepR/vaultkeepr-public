import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { resolve } from "path";

function readFile(relPath: string): string {
  return readFileSync(resolve(import.meta.dirname, relPath), "utf-8");
}

/**
 * The "J'ai deja un coffre" screen (UnlockScreen) must keep the join-by-code
 * entry ("Rejoindre votre compte", keyJoin) visible on its main render, ranked
 * with the other unlock methods and above the master password row (same rank
 * since commit b0266888).
 *
 * Visibility without scrolling is geometric (popup body is 640x600,
 * popup-src/src/index.css) and is proven by measurement on the built popup,
 * not by this source-analysis test.
 */
describe("UnlockScreen — join-by-code visibility", () => {
  const src = readFile("../../popup-src/src/components/locked/UnlockScreen.tsx");

  it("renders the join-by-code card on the main unlock screen", () => {
    const mainScreen = src.slice(src.indexOf("if (passageOffer)"));
    expect(mainScreen).toContain("keyJoin.joinTitle");
    expect(mainScreen).toContain("keyJoin.joinIntro");
  });

  it("shows the join-by-code card without expanding anything", () => {
    const ghostCard = src.slice(src.indexOf("lv-method-card--ghost"));
    const headerPart = ghostCard.slice(0, ghostCard.indexOf("showJoinForm &&"));
    expect(headerPart).toContain("keyJoin.joinTitle");
    expect(headerPart).toContain("keyJoin.joinIntro");
  });

  it("ranks the join-by-code card above the master password row", () => {
    const mainScreen = src.slice(src.indexOf("if (passageOffer)"));
    const joinPos = mainScreen.indexOf("keyJoin.joinTitle");
    const passwordPos = mainScreen.indexOf("lv-unlock-row");
    expect(joinPos).toBeGreaterThan(-1);
    expect(passwordPos).toBeGreaterThan(-1);
    expect(joinPos).toBeLessThan(passwordPos);
  });
});
