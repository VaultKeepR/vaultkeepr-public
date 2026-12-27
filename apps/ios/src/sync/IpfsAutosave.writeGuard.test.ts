import {describe, it, expect} from "vitest";
import {readFileSync} from "node:fs";

// The write path of the autosave: the remote pointer is read strictly, and nothing that fails there is swallowed.
// These checks pin the invariants in the source (the component itself needs a device to run).
const SRC = readFileSync(new URL("./IpfsAutosave.tsx", import.meta.url).pathname, "utf8");

describe("autosave write path: a failed remote read stops the upload", () => {
  it("reads the remote pointer with the strict reader before writing", () => {
    expect(SRC).toContain("const remoteCid = await fetchVaultCidStrict(effectiveAddress);");
  });

  it("a failed merge is rethrown, never uploaded over", () => {
    expect(SRC).not.toContain("upload local quand même");
    expect(SRC).toContain("throw pullErr;");
  });

  it("no empty catch swallows the remote check", () => {
    expect(SRC).not.toContain("} catch (_) {}");
  });
});

describe("autosave: no 30-day delegation, no static fallback", () => {
  it("creates no delegation, anywhere", () => {
    expect(SRC).not.toContain("getAutosaveDelegationSignMessage");
    expect(SRC).not.toContain("setStoredAutosaveDelegation");
    expect(SRC).not.toContain("ensureAutosaveDelegation");
  });

  it("gates the upload on a proof signed now, and keeps no static fallback", () => {
    expect(SRC).toContain('if (await ownerProofOrNull(effectiveAddress, "upload")) {');
    expect(SRC).not.toContain("const unlockDel");
  });
});
