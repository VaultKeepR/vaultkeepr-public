import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { resolve } from "path";

function readFile(relPath: string): string {
  return readFileSync(resolve(import.meta.dirname, relPath), "utf-8");
}

const unlock = readFile("../../popup-src/src/components/locked/UnlockScreen.tsx");

/** The join flow must not announce success until the vault is actually loaded. */
describe("UnlockScreen — join-by-code completion", () => {
  it("never shows the success toast before the vault has been loaded", () => {
    const codeSubmit = unlock.slice(unlock.indexOf("const submitJoinCode"), unlock.indexOf("const submitJoinPassword"));
    expect(codeSubmit).not.toContain("toast.success");
    const passwordSubmit = unlock.slice(unlock.indexOf("const submitJoinPassword"), unlock.indexOf("const [unlockStatus"));
    const toastAt = passwordSubmit.indexOf("toast.success");
    const unlockAt = passwordSubmit.indexOf('type: "UNLOCK_FROM_IPFS"');
    expect(unlockAt).toBeGreaterThan(-1);
    expect(toastAt).toBeGreaterThan(unlockAt);
  });

  it("offers a precise failure reason, a retry action and a loading state", () => {
    expect(unlock).toContain("keyJoin.loadingVault");
    expect(unlock).toContain("keyJoin.retry");
    expect(unlock).toContain("keyJoin.passwordPrompt");
    expect(unlock).toContain("keyJoin.unlockFailed");
  });
});

/** A delayed background reply must never re-open a vault that was locked meanwhile. */
describe("UnlockScreen — late PRF unlock response", () => {
  it("ignores PASSKEY_PRF_UNLOCK completion after unmount/re-lock", () => {
    expect(unlock).toContain("const mountedRef = useRef(true)");
    expect(unlock).toContain("mountedRef.current = false");
    const start = unlock.indexOf("const handlePrfUnlock");
    const end = unlock.indexOf("const PAIR_API_BASE", start);
    const handler = unlock.slice(start, end);
    expect(start).toBeGreaterThan(-1);
    expect(end).toBeGreaterThan(start);
    const getAt = handler.indexOf("navigator.credentials.get(");
    const guardAfterGet = handler.indexOf("if (!mountedRef.current) return;", getAt);
    const resultAt = handler.indexOf('type: "PASSKEY_PRF_UNLOCK"');
    const guardAfterResult = handler.indexOf("if (!mountedRef.current) return;", resultAt);
    const setLockedAt = handler.indexOf("await setLocked(false);", resultAt);
    const catchAt = handler.indexOf("} catch (e: unknown) {");
    const guardInCatch = handler.indexOf("if (!mountedRef.current) return;", catchAt);
    expect(guardAfterGet).toBeGreaterThan(getAt);
    expect(guardAfterResult).toBeGreaterThan(resultAt);
    expect(setLockedAt).toBeGreaterThan(guardAfterResult);
    expect(guardInCatch).toBeGreaterThan(catchAt);
  });
});

/** NotAllowedError cannot distinguish picker cancellation from an absent credential. */
describe("UnlockScreen — ambiguous WebAuthn rejection", () => {
  it("keeps the passkey action retryable and never marks it unavailable", () => {
    const start = unlock.indexOf("const handlePrfUnlock");
    const end = unlock.indexOf("const PAIR_API_BASE", start);
    const handler = unlock.slice(start, end);
    const catchAt = handler.indexOf("} catch (e: unknown) {");
    const catchBlock = handler.slice(catchAt, handler.indexOf("} finally", catchAt));
    expect(catchAt).toBeGreaterThan(-1);
    expect(catchBlock).toContain("mapPrfUnlockError(e)");
    expect(catchBlock).toContain("setUnlockStatus(t(mapped.statusKey))");
    expect(catchBlock).toContain("setUnlockError(false)");
    expect(catchBlock).not.toContain("PASSKEY_PRF_MARK_UNAVAILABLE");
    expect(catchBlock).not.toContain("setPrfAvailable(false)");
    expect(catchBlock).not.toContain("setPrfStale(true)");
    expect(catchBlock).not.toContain("passkey.staleOnDevice");
    expect(catchBlock).not.toContain("passkey.missingOnDevice");
  });
});
