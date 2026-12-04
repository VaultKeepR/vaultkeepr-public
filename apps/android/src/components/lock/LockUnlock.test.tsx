import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { resolve } from "path";

function readFile(relPath: string): string {
  return readFileSync(resolve(import.meta.dirname, relPath), "utf-8");
}

describe("LockUnlock — Android (join-by-code visibility)", () => {
  const src = readFile("./LockUnlock.tsx");

  it("shows the join-by-code card on the main unlock screen", () => {
    const mainScreen = src.slice(src.indexOf("const insets = useSafeAreaInsets()"));
    expect(mainScreen).toContain("keyJoin.joinTitle");
    expect(mainScreen).toContain("keyJoin.joinIntro");
    expect(mainScreen).toContain("collapsible");
  });

  it("ranks the join-by-code card above the master password method", () => {
    const mainScreen = src.slice(src.indexOf("const insets = useSafeAreaInsets()"));
    const joinPos = mainScreen.indexOf("keyJoin.joinTitle");
    const passwordPos = mainScreen.indexOf("common.masterPassword");
    expect(joinPos).toBeGreaterThan(-1);
    expect(passwordPos).toBeGreaterThan(-1);
    expect(joinPos).toBeLessThan(passwordPos);
  });

  it("shares one join form between the main screen and the IPFS flow", () => {
    const formDef = src.indexOf("const joinForm = joinDone");
    expect(formDef).toBeGreaterThan(-1);
    expect(src).toContain("{joinForm}");
    expect((src.match(/\{joinForm\}/g) || []).length).toBe(2);
  });

  it("keeps the join-by-code entry inside the IPFS flow (no removed access)", () => {
    expect(src).toMatch(/if\s*\(\s*showIpfsFlow\s*\)/);
    expect(src).toContain("hasKey === false || joinDone");
    expect(src).toContain("submitJoinCode");
  });
});
