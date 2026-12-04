import { describe, expect, it } from "vitest";
import { readFile, stat } from "node:fs/promises";
import { parseAgentVaultSummary } from "@vaultkeepr/core";
import { loadLocalVault, saveLocalVault } from "../vault-store";
import { buildVaultSummary, vaultSummaryPath, writeVaultSummary } from "../vault-summary";
import { entry, fakeIdentity, fakeVault, tempPaths } from "./helpers";

const SECRET = "sk-live-never-in-a-summary";
const TOTP = "JBSWY3DPEHPK3PXP";
const NOTE = "note privee qui ne doit pas sortir";

function vaultWithSecrets() {
  return fakeVault([
    Object.assign(
      entry({
        id: "entry-openrouter",
        title: "OpenRouter",
        username: "",
        password: SECRET,
        url: "https://openrouter.ai/api/v1",
        notes: NOTE
      }),
      { type: "api", totpSecret: TOTP, modifiedAt: 1_700_000_000_000 }
    )
  ]);
}

describe("vault summary (agent CLI staleness input)", () => {
  it("projects ids, labels, URLs and edit timestamps only", () => {
    const summary = buildVaultSummary(vaultWithSecrets(), 1_700_000_001_000);

    expect(summary.version).toBe(1);
    expect(summary.savedAt).toBe(1_700_000_001_000);
    expect(summary.entries).toHaveLength(1);
    const only = summary.entries[0];
    expect(only?.id).toBe("entry-openrouter");
    expect(only?.label).toBe("OpenRouter");
    expect(only?.url).toBe("https://openrouter.ai/api/v1");
    expect(only?.modifiedAt).toBe(1_700_000_000_000);
    expect(Object.keys(only ?? {}).sort()).toEqual([
      "id",
      "label",
      "modifiedAt",
      "url"
    ]);

    const serialised = JSON.stringify(summary);
    expect(serialised).not.toContain(SECRET);
    expect(serialised).not.toContain(TOTP);
    expect(serialised).not.toContain(NOTE);
  });

  it("is written owner-only next to the sealed vault on every save", async () => {
    const paths = await tempPaths();
    const identity = fakeIdentity();
    const vault = vaultWithSecrets();

    await saveLocalVault(paths.vaultPath, identity, { vault, base: null }, 42);

    const summaryPath = vaultSummaryPath(paths.dir);
    const raw = await readFile(summaryPath, "utf8");
    const summary = parseAgentVaultSummary(raw);
    expect(summary).not.toBeNull();
    expect(summary?.savedAt).toBe(42);
    expect(summary?.entries[0]?.id).toBe("entry-openrouter");

    const mode = (await stat(summaryPath)).mode & 0o777;
    expect(mode).toBe(0o600);

    // The sealed vault still opens: the summary is a projection, not a copy.
    const reopened = await loadLocalVault(paths.vaultPath, identity);
    expect(reopened?.vault.entries[0]?.password).toBe(SECRET);
  });

  it("writes an explicit empty summary for a vault without entries", async () => {
    const paths = await tempPaths();
    await writeVaultSummary(paths.dir, fakeVault([]), 7);

    const summary = parseAgentVaultSummary(
      await readFile(vaultSummaryPath(paths.dir), "utf8")
    );
    expect(summary?.entries).toEqual([]);
    expect(summary?.savedAt).toBe(7);
  });
});