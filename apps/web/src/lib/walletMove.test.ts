import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { legacyWriteDecision, moveDecision } from "./walletMove";
import { setCidForWallet, getCidForWallet, markPointerMoved, pointerMoved, pointerMovedTo } from "../app/api/vault-cid/store";

const TARGET = "0x5555555555555555555555555555555555555555";
const OTHER = "0x6666666666666666666666666666666666666666";

describe("legacy writes after a move", () => {
  it("refuses writes once the identity has moved", () => {
    expect(legacyWriteDecision("sa")).toEqual({ ok: false, status: 409, error: "identity moved", moved: "sa" });
  });
  it("allows writes while the identity has not moved", () => {
    expect(legacyWriteDecision(undefined)).toEqual({ ok: true });
  });
});

describe("move decision", () => {
  const base = { hasLegacyPointer: true, alreadyMoved: false, target: TARGET, smartAccountHasPointer: true };
  it("refuses a move without a legacy pointer", () => {
    expect(moveDecision({ ...base, hasLegacyPointer: false })).toMatchObject({ ok: false, status: 404 });
  });
  it("refuses a move before the Smart Account copy exists", () => {
    expect(moveDecision({ ...base, smartAccountHasPointer: false })).toMatchObject({ ok: false, status: 409 });
  });
  it("accepts a move once the copy exists", () => {
    expect(moveDecision(base)).toEqual({ ok: true, alreadyMoved: false });
  });
  it("is idempotent for the same target, whatever the case", () => {
    expect(moveDecision({ ...base, alreadyMoved: true, movedTo: TARGET.toUpperCase() })).toEqual({ ok: true, alreadyMoved: true });
  });
  it("refuses a second, different target", () => {
    expect(moveDecision({ ...base, alreadyMoved: true, movedTo: OTHER })).toMatchObject({ ok: false, status: 409 });
  });
  it("fails closed when a moved pointer has no recorded target", () => {
    expect(moveDecision({ ...base, alreadyMoved: true, movedTo: undefined })).toMatchObject({ ok: false, status: 409 });
  });
});

describe("store keeps the moved marker and its target", () => {
  const addr = "0x3333333333333333333333333333333333333333";
  let storeDir = "";
  beforeAll(() => {
    // Isolated store: the test must never touch the real pointer file.
    storeDir = mkdtempSync(join(tmpdir(), "vk-walletmove-"));
    process.env.VAULT_CID_STORE_DIR = storeDir;
  });
  afterAll(() => {
    delete process.env.VAULT_CID_STORE_DIR;
    rmSync(storeDir, { recursive: true, force: true });
  });
  it("marks the legacy entry with its target, keeps it readable, and survives a later write", () => {
    setCidForWallet(addr, "QmTestMoved", 1000);
    expect(pointerMoved(addr)).toBeUndefined();
    expect(markPointerMoved(addr, "sa", TARGET)).toBe(true);
    expect(pointerMoved(addr)).toBe("sa");
    expect(pointerMovedTo(addr)).toBe(TARGET.toLowerCase());
    expect(getCidForWallet(addr)?.cid).toBe("QmTestMoved");
    setCidForWallet(addr, "QmOther", 2000);
    expect(pointerMoved(addr)).toBe("sa");
    expect(pointerMovedTo(addr)).toBe(TARGET.toLowerCase());
    expect(getCidForWallet(addr)?.cid).toBe("QmOther");
  });
  it("reports false for an unknown pointer", () => {
    expect(markPointerMoved("0x4444444444444444444444444444444444444444", "sa", TARGET)).toBe(false);
  });
});
