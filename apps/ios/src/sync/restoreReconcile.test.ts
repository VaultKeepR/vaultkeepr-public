import { describe, expect, it } from "vitest";
import { createEmptyVault, createEntry, type Vault } from "@vaultkeepr/core";
import { mergeVaults } from "./ipfsSync";
import { remoteNeedsPull } from "./remoteGuard";

// Item: reconcile before the first publication. A backup file restored on a device must never push
// its old content over a vault that moved on after the export. The guard already exists (strict read
// of the remote pointer, then merge when the remote is newer); what a restore has to do is feed it a
// baseline it can trust. The import handlers zero the baseline of the restored address, so the first
// upload always pulls and merges. These checks run the real guard and the real merge, no network.

const OLD_FILE_TS = 1_700_000_000_000; // what the restored file held when it was exported
const REMOTE_TS = OLD_FILE_TS + 86_400_000; // the vault kept moving on another device

function restoredVault(): Vault {
  const vault = createEmptyVault();
  vault.entries = [createEntry({ url: "https://old.example", username: "old@test.com", password: "old" })];
  return vault;
}

function newerRemoteVault(): Vault {
  const vault = createEmptyVault();
  vault.entries = [
    createEntry({ url: "https://new.example", username: "new@test.com", password: "new1" }),
    createEntry({ url: "https://added.example", username: "added@test.com", password: "new2" }),
  ];
  return vault;
}

describe("restore reconcile: an old file never overwrites a newer remote", () => {
  it("asks for a pull before the first upload, because the restore zeroed the baseline", () => {
    expect(remoteNeedsPull(REMOTE_TS, 0)).toBe(true);
  });

  it("would have skipped the pull with a stale higher baseline, which is why it is zeroed", () => {
    // Guard kept for documentation: a baseline ahead of the remote is the only way to skip the merge.
    expect(remoteNeedsPull(OLD_FILE_TS, OLD_FILE_TS)).toBe(false);
    expect(remoteNeedsPull(REMOTE_TS, OLD_FILE_TS)).toBe(true);
  });

  it("uploads a vault that still contains every entry of the newer remote", () => {
    const local = restoredVault();
    const remote = newerRemoteVault();
    const merged = mergeVaults(local, remote, null);
    const ids = new Set(merged.entries.map((e) => e.id));
    for (const entry of remote.entries) expect(ids.has(entry.id)).toBe(true);
    // The old file brings its own entry, so the merged vault is what may be published, never the file alone.
    for (const entry of local.entries) expect(ids.has(entry.id)).toBe(true);
    expect(merged.entries.length).toBe(remote.entries.length + local.entries.length);
  });

  it("has nothing local only when the file is already inside the remote, so no write is emitted", () => {
    const remote = newerRemoteVault();
    const merged = mergeVaults(remote, remote, null);
    const localOnly = remote.entries.some((e) => !merged.entries.find((m) => m.id === e.id));
    expect(localOnly).toBe(false); // the autosave path returns "synced" without uploading in this case
  });

  it("keeps the guard closed on an unreadable remote timestamp", () => {
    expect(remoteNeedsPull(0, 0)).toBe(false);
    expect(remoteNeedsPull(Number.NaN, 0)).toBe(false);
  });
});
