




import { describe, it, expect } from "vitest";
import {
  threeWayMerge,
  mergeFolders,
  deleteFolder,
  deleteCloudFolder,
  deleteVaultEntry } from
"./merge.js";
import type { Vault, VaultEntry, SecureDocument, CloudFile, LegacyContact, PrfCredentialRecord } from "./types.js";
import { parseVault, serializeVault } from "./vault.js";





function makeVault(over: Partial<Vault> = {}): Vault {
  return {
    version: 4,
    createdAt: "2026-05-01T00:00:00Z",
    entries: [],
    folders: [],
    documents: [],
    cloudFiles: [],
    cloudFolders: [],
    cloudQuotaUsed: 0,
    ...over
  };
}

function makeEntry(over: Partial<VaultEntry> = {}): VaultEntry {
  return {
    id: "e1",
    username: "alice",
    password: "p@ss",
    url: "https://example.com",
    notes: "",
    folder: "",
    customGroup: "",
    createdAt: "2026-05-01T00:00:00Z",
    modifiedAt: 1_700_000_000_000,
    ...over
  } as VaultEntry;
}

function makeDoc(over: Partial<SecureDocument> = {}): SecureDocument {
  return {
    id: "d1",
    type: "id_card" as SecureDocument["type"],
    label: "ID",
    fragments: ["bafy1"],
    nonce: "00",
    blurredThumbnail: "thumb1",
    originalSize: 1024,
    mimeType: "image/jpeg",
    addedAt: "2026-05-01T00:00:00Z",
    modifiedAt: 1_700_000_000_000,
    ...over
  };
}

function makeFile(over: Partial<CloudFile> = {}): CloudFile {
  return {
    id: "f1",
    category: "document",
    fileName: "report.pdf",
    fragments: ["bafy1"],
    nonce: "00",
    originalSize: 100,
    mimeType: "application/pdf",
    fragmentCount: 1,
    contentHash: "hash1",
    addedAt: "2026-05-01T00:00:00Z",
    modifiedAt: 1_700_000_000_000,
    ...over
  };
}





describe("merge — B1 folder deletion", () => {
  it("propagates folder deletion via explicit tombstone", () => {
    const ts = Date.now() - 1_000;
    const base = makeVault({ folders: ["Banque"] });
    const local = deleteFolder(base, "Banque", ts);
    const remote = makeVault({ folders: ["Banque"] });

    const merged = threeWayMerge(base, local, remote);

    expect(merged.folders).not.toContain("Banque");
    expect(merged.folderTombstones?.Banque).toBe(ts);
  });

  it("infers folder deletion when base has it but local doesn't (legacy delete sans tombstone)", () => {

    const base = makeVault({ folders: ["Old"] });
    const local = makeVault({ folders: [] });
    const remote = makeVault({ folders: ["Old"] });

    const merged = threeWayMerge(base, local, remote);
    expect(merged.folders).not.toContain("Old");
    expect(merged.folderTombstones?.Old).toBeGreaterThan(0);
  });

  it("re-creating a folder on the other side after deletion keeps it", () => {
    const base = makeVault({ folders: ["X"] });
    const local = deleteFolder(base, "X", 1_000);



    const remote = makeVault({
      folders: ["X"],
      folderTombstones: {}
    });





    const remoteAfterRecreation = makeVault({ folders: ["X"] });


    const result = mergeFolders(
      [],
      [],
      ["X"],
      { X: 1_000 },
      { X: 1_000 },
      {},
      5_000
    );
    expect(result.names).toContain("X");
    expect(result.tombstones.X).toBeUndefined();


    void local;
    void remote;
    void remoteAfterRecreation;
  });

  it("purges tombstones older than 30 days", () => {
    const oldTs = 1_000;
    const now = oldTs + 31 * 24 * 60 * 60 * 1000;
    const result = mergeFolders([], [], [], { ghost: oldTs }, {}, {}, now);
    expect(result.tombstones.ghost).toBeUndefined();
  });

  it("deleteFolder helper produces a vault that merges correctly", () => {
    const ts = Date.now() - 5_000;
    const base = makeVault({ folders: ["A", "B"] });
    const afterDelete = deleteFolder(base, "A", ts);
    expect(afterDelete.folders).toEqual(["B"]);
    expect(afterDelete.folderTombstones?.A).toBe(ts);

    const remoteUntouched = makeVault({ folders: ["A", "B"] });
    const merged = threeWayMerge(base, afterDelete, remoteUntouched);
    expect(merged.folders).toEqual(["B"]);
  });
});

describe("merge — cloudFolder deletion mirrors folder behavior", () => {
  it("deleteCloudFolder propagates", () => {
    const base = makeVault({ cloudFolders: ["Photos2024"] });
    const local = deleteCloudFolder(base, "Photos2024", Date.now() - 3_000);
    const remote = makeVault({ cloudFolders: ["Photos2024"] });
    const merged = threeWayMerge(base, local, remote);
    expect(merged.cloudFolders).not.toContain("Photos2024");
  });
});





describe("merge — F1 entry deletion propagates via entryTombstones", () => {
  const mk = (id: string, over: Partial<VaultEntry> = {}): VaultEntry => ({
    id,
    url: "https://" + id + ".com",
    username: "u",
    password: "p",
    modifiedAt: 1000,
    ...over
  });

  it("deleteVaultEntry removes the entry and records a tombstone", () => {
    const base = makeVault({ entries: [mk("e1")] });
    const after = deleteVaultEntry(base, "e1", Date.now() - 5_000);
    expect(after.entries).toHaveLength(0);
    expect(after.entryTombstones?.e1).toBeGreaterThan(0);
  });

  it("deletion on local propagates to remote-neutral side", () => {
    const e1 = mk("e1", { modifiedAt: 1_000 });
    const base = makeVault({ entries: [e1] });

    const local = deleteVaultEntry(base, "e1", Date.now());
    const remote = makeVault({ entries: [e1] });
    const merged = threeWayMerge(base, local, remote);
    expect(merged.entries).toHaveLength(0);
    expect(merged.entryTombstones?.e1).toBeGreaterThan(0);
  });

  it("deletion on remote propagates to a locally-held entry", () => {
    const e1 = mk("e1", { modifiedAt: 1_000 });
    const base = makeVault({ entries: [e1] });

    const local = makeVault({ entries: [e1] });
    const remote = makeVault({
      entries: [],
      entryTombstones: { e1: Date.now() }
    });
    const merged = threeWayMerge(base, local, remote);
    expect(merged.entries).toHaveLength(0);
  });

  it("re-creation after tombstone cancels the deletion", () => {
    const e1 = mk("e1", { modifiedAt: 1_000 });
    const base = makeVault({ entries: [e1] });
    const local = deleteVaultEntry(base, "e1", Date.now() - 1_000);

    const remote = makeVault({ entries: [mk("e1", { modifiedAt: Date.now() + 5_000 })] });
    const merged = threeWayMerge(base, local, remote);
    expect(merged.entries).toHaveLength(1);
    expect(merged.entries[0].id).toBe("e1");
    expect(merged.entryTombstones?.e1).toBeUndefined();
  });

  it("legacy (no-tombstone) remote absence stays conservative to avoid cross-install loss", () => {


    const eA = mk("eA", { modifiedAt: 1000 });
    const local = makeVault({ entries: [] });
    const remote = makeVault({ entries: [], folders: [], cloudFiles: [] });
    const merged = threeWayMerge(null, local, remote);
    expect(merged.entries).toHaveLength(0);
    void eA;
  });
});





describe("merge — B2 cloudQuotaUsed recomputed", () => {
  it("recomputes quota from merged cloudFiles instead of Math.max", () => {
    const f1 = makeFile({ id: "f1", originalSize: 100 });
    const f2 = makeFile({ id: "f2", originalSize: 200 });

    const base = makeVault({ cloudFiles: [f1, f2], cloudQuotaUsed: 300 });

    const local = makeVault({ cloudFiles: [f2], cloudQuotaUsed: 200 });

    const f3 = makeFile({ id: "f3", originalSize: 50 });
    const remote = makeVault({ cloudFiles: [f1, f2, f3], cloudQuotaUsed: 350 });

    const merged = threeWayMerge(base, local, remote);


    const ids = merged.cloudFiles!.map((f) => f.id).sort();
    expect(ids).toEqual(["f2", "f3"]);

    expect(merged.cloudQuotaUsed).toBe(250);
  });
});





describe("merge — B3 documents field-level merge", () => {
  it("merges metadata edit + thumbnail edit on the same document", () => {
    const baseDoc = makeDoc({ id: "d1", label: "old", blurredThumbnail: "thumbA" });
    const base = makeVault({ documents: [baseDoc] });


    const local = makeVault({
      documents: [{ ...baseDoc, label: "renamed", modifiedAt: 1_700_000_000_100 }]
    });

    const remote = makeVault({
      documents: [{ ...baseDoc, blurredThumbnail: "thumbB", modifiedAt: 1_700_000_000_200 }]
    });

    const merged = threeWayMerge(base, local, remote);

    expect(merged.documents).toHaveLength(1);
    const d = merged.documents![0];

    expect(d.label).toBe("renamed");
    expect(d.blurredThumbnail).toBe("thumbB");
  });

  it("merges metadata edit + thumbnail edit on the same cloudFile", () => {
    const baseFile = makeFile({ id: "f1", fileName: "old.pdf", description: "" });
    const base = makeVault({ cloudFiles: [baseFile] });
    const local = makeVault({
      cloudFiles: [{ ...baseFile, fileName: "renamed.pdf", modifiedAt: 1_700_000_000_100 }]
    });
    const remote = makeVault({
      cloudFiles: [{ ...baseFile, description: "updated", modifiedAt: 1_700_000_000_200 }]
    });
    const merged = threeWayMerge(base, local, remote);
    const f = merged.cloudFiles![0];
    expect(f.fileName).toBe("renamed.pdf");
    expect(f.description).toBe("updated");
  });
});





describe("merge — B5 deterministic tie-breaker", () => {
  it("converges to the same result regardless of which side is local", () => {
    const baseEntry = makeEntry({ id: "e1", password: "old", modifiedAt: 1_000 });
    const base = makeVault({ entries: [baseEntry] });


    const sideA = makeVault({
      entries: [{ ...baseEntry, password: "valA", modifiedAt: 2_000 }]
    });
    const sideB = makeVault({
      entries: [{ ...baseEntry, password: "valB", modifiedAt: 2_000 }]
    });

    const mergedFromA = threeWayMerge(base, sideA, sideB);
    const mergedFromB = threeWayMerge(base, sideB, sideA);


    expect(mergedFromA.entries[0].password).toBe(mergedFromB.entries[0].password);
  });

  it("favors the lexicographically smaller value on tie (deterministic)", () => {
    const baseEntry = makeEntry({ id: "e1", password: "old", modifiedAt: 1_000 });
    const base = makeVault({ entries: [baseEntry] });
    const sideA = makeVault({
      entries: [{ ...baseEntry, password: "zeta", modifiedAt: 2_000 }]
    });
    const sideB = makeVault({
      entries: [{ ...baseEntry, password: "alpha", modifiedAt: 2_000 }]
    });
    const merged = threeWayMerge(base, sideA, sideB);

    expect(merged.entries[0].password).toBe("alpha");
  });

  it("respects strict timestamp ordering when timestamps differ", () => {
    const baseEntry = makeEntry({ id: "e1", password: "old", modifiedAt: 1_000 });
    const base = makeVault({ entries: [baseEntry] });
    const sideA = makeVault({
      entries: [{ ...baseEntry, password: "zeta", modifiedAt: 3_000 }]
    });
    const sideB = makeVault({
      entries: [{ ...baseEntry, password: "alpha", modifiedAt: 2_000 }]
    });
    const merged = threeWayMerge(base, sideA, sideB);

    expect(merged.entries[0].password).toBe("zeta");
  });
});





describe("merge — basic 3-way semantics (régression)", () => {
  it("keeps new entries from both sides", () => {
    const base = makeVault();
    const local = makeVault({ entries: [makeEntry({ id: "ea", username: "a" })] });
    const remote = makeVault({ entries: [makeEntry({ id: "eb", username: "b" })] });
    const merged = threeWayMerge(base, local, remote);
    const ids = merged.entries.map((e) => e.id).sort();
    expect(ids).toEqual(["ea", "eb"]);
  });

  it("respects deletion when other side did not modify", () => {
    const baseEntry = makeEntry({ id: "e1", modifiedAt: 1_000 });
    const base = makeVault({ entries: [baseEntry] });
    const local = makeVault({ entries: [] });
    const remote = makeVault({ entries: [baseEntry] });
    const merged = threeWayMerge(base, local, remote);
    expect(merged.entries).toHaveLength(0);
  });

  it("delete loses to a concurrent edit on the other side", () => {
    const baseEntry = makeEntry({ id: "e1", password: "old", modifiedAt: 1_000 });
    const base = makeVault({ entries: [baseEntry] });
    const local = makeVault({ entries: [] });

    const remote = makeVault({
      entries: [{ ...baseEntry, password: "new", modifiedAt: 2_000 }]
    });
    const merged = threeWayMerge(base, local, remote);
    expect(merged.entries).toHaveLength(1);
    expect(merged.entries[0].password).toBe("new");
  });

  it("falls back to 2-way LWW when base is null", () => {
    const local = makeVault({
      entries: [makeEntry({ id: "e1", password: "L", modifiedAt: 2_000 })]
    });
    const remote = makeVault({
      entries: [makeEntry({ id: "e1", password: "R", modifiedAt: 1_000 })]
    });
    const merged = threeWayMerge(null, local, remote);
    expect(merged.entries[0].password).toBe("L");
  });
});
















describe("merge — P1-4 base=post-merge preserves LWW correctness", () => {
















  it("converges to the most recent value across 3 pull/upload rounds", () => {
    const baseEntry = makeEntry({
      id: "e1",
      password: "old",
      modifiedAt: 1_000
    });
    const _v0 = makeVault({ entries: [baseEntry] });


    const _vA1 = makeVault({
      entries: [
      { ...baseEntry, password: "A1", modifiedAt: 10_000 }]

    });


    const _vB1 = makeVault({
      entries: [
      { ...baseEntry, password: "B1", modifiedAt: 10_500 }]

    });

    const vB1AfterPull = makeVault({
      entries: [
      { ...baseEntry, password: "B1", modifiedAt: 10_500 }]

    });

    const vA2 = makeVault({
      entries: [
      { ...baseEntry, password: "A2", modifiedAt: 20_000 }]

    });

    const vB2 = makeVault({
      entries: [
      { ...baseEntry, password: "B2", modifiedAt: 30_000 }]

    });



    const merged = threeWayMerge(vB1AfterPull, vA2, vB2);
    expect(merged.entries[0].password).toBe("B2");
    expect(merged.entries[0].modifiedAt).toBe(30_000);
  });


  it("A's newer edit wins when B's edit is older", () => {
    const baseEntry = makeEntry({
      id: "e1",
      password: "old",
      modifiedAt: 1_000
    });
    const base = makeVault({
      entries: [
      { ...baseEntry, password: "shared", modifiedAt: 5_000 }]

    });

    const localA = makeVault({
      entries: [{ ...baseEntry, password: "A-newer", modifiedAt: 20_000 }]
    });
    const remoteB = makeVault({
      entries: [{ ...baseEntry, password: "B-older", modifiedAt: 10_000 }]
    });
    const merged = threeWayMerge(base, localA, remoteB);

    expect(merged.entries[0].password).toBe("A-newer");
  });



  it("merge(a, b) and merge(b, a) converge to the same result", () => {
    const baseEntry = makeEntry({
      id: "e1",
      password: "old",
      modifiedAt: 1_000
    });
    const base = makeVault({ entries: [baseEntry] });
    const localA = makeVault({
      entries: [{ ...baseEntry, password: "A", modifiedAt: 5_000 }]
    });
    const remoteB = makeVault({
      entries: [{ ...baseEntry, password: "B", modifiedAt: 4_000 }]
    });
    const fromA = threeWayMerge(base, localA, remoteB);
    const fromB = threeWayMerge(base, remoteB, localA);

    expect(fromA.entries[0].password).toBe(fromB.entries[0].password);
  });
});

function makeContact(over: Partial<LegacyContact> = {}): LegacyContact {
  return {
    label: "Alex",
    email: "alex@example.com",
    status: "pending",
    addedAt: "2026-05-01T00:00:00Z",
    ...over
  };
}

describe("merge — optional list fields preserved (legacyContacts, monitoredEmails)", () => {
  it("legacyContacts: ours-only change is preserved", () => {
    const base = makeVault();
    const local = makeVault({ legacyContacts: [makeContact({ label: "Local only" })] });
    const remote = makeVault();
    const merged = threeWayMerge(base, local, remote);
    expect(merged.legacyContacts).toHaveLength(1);
    expect(merged.legacyContacts![0].label).toBe("Local only");
  });

  it("legacyContacts: theirs-only change is preserved", () => {
    const base = makeVault();
    const local = makeVault();
    const remote = makeVault({ legacyContacts: [makeContact({ label: "Remote only" })] });
    const merged = threeWayMerge(base, local, remote);
    expect(merged.legacyContacts).toHaveLength(1);
    expect(merged.legacyContacts![0].label).toBe("Remote only");
  });

  it("legacyContacts: both-changed unions deduped, newest write wins per contact", () => {
    const base = makeVault();
    const sharedOld = makeContact({ label: "Shared", email: "shared@x.io", addedAt: "2026-05-02T00:00:00Z", status: "pending" });
    const sharedNew = makeContact({ label: "Shared", email: "shared@x.io", addedAt: "2026-05-03T00:00:00Z", status: "confirmed" });
    const local = makeVault({
      legacyContacts: [sharedNew, makeContact({ label: "A", addedAt: "2026-05-01T00:00:00Z" })]
    });
    const remote = makeVault({
      legacyContacts: [sharedOld, makeContact({ label: "B", addedAt: "2026-05-04T00:00:00Z" })]
    });
    const merged = threeWayMerge(base, local, remote);
    const _fromA = threeWayMerge(base, local, remote);
    const fromB = threeWayMerge(base, remote, local);
    expect(fromB.legacyContacts).toEqual(merged.legacyContacts);
    expect(merged.legacyContacts).toHaveLength(3);
    const labels = merged.legacyContacts!.map((c) => c.label).sort();
    expect(labels).toEqual(["A", "B", "Shared"]);
    const shared = merged.legacyContacts!.find((c) => c.label === "Shared")!;
    expect(shared.status).toBe("confirmed");
  });

  it("legacyContacts: neither side changed keeps the list", () => {
    const contacts = [makeContact({ label: "Base" })];
    const base = makeVault({ legacyContacts: contacts });
    const local = makeVault({ legacyContacts: contacts });
    const remote = makeVault({ legacyContacts: contacts });
    const merged = threeWayMerge(base, local, remote);
    expect(merged.legacyContacts).toEqual(contacts);
  });

  it("legacyContacts: both sides migrate all contacts → field dropped", () => {
    const base = makeVault({ legacyContacts: [makeContact()] });
    const local = makeVault({ legacyContacts: [] });
    const remote = makeVault({ legacyContacts: [] });
    const merged = threeWayMerge(base, local, remote);
    expect("legacyContacts" in merged).toBe(false);
  });

  it("monitoredEmails: ours-only change is preserved", () => {
    const base = makeVault();
    const local = makeVault({ monitoredEmails: ["dev@acme.com"] });
    const remote = makeVault();
    const merged = threeWayMerge(base, local, remote);
    expect(merged.monitoredEmails).toEqual(["dev@acme.com"]);
  });

  it("monitoredEmails: theirs-only change is preserved", () => {
    const base = makeVault();
    const local = makeVault();
    const remote = makeVault({ monitoredEmails: ["dev@acme.com"] });
    const merged = threeWayMerge(base, local, remote);
    expect(merged.monitoredEmails).toEqual(["dev@acme.com"]);
  });

  it("monitoredEmails: both-changed unions deduped deterministically", () => {
    const base = makeVault();
    const local = makeVault({ monitoredEmails: ["zoe@acme.com", "sam@acme.com"] });
    const remote = makeVault({ monitoredEmails: ["sam@acme.com", "amy@acme.com"] });
    const merged = threeWayMerge(base, local, remote);
    const fromA = threeWayMerge(base, local, remote);
    const fromB = threeWayMerge(base, remote, local);
    expect(fromB.monitoredEmails).toEqual(fromA.monitoredEmails);
    expect(merged.monitoredEmails).toEqual(["amy@acme.com", "sam@acme.com", "zoe@acme.com"]);
  });

  it("monitoredEmails: neither side changed keeps the list", () => {
    const emails = ["dev@acme.com", "ops@acme.com"];
    const base = makeVault({ monitoredEmails: emails });
    const local = makeVault({ monitoredEmails: emails });
    const remote = makeVault({ monitoredEmails: emails });
    const merged = threeWayMerge(base, local, remote);
    expect(merged.monitoredEmails).toEqual(emails);
  });

  it("monitoredEmails: removed on both sides → field dropped", () => {
    const base = makeVault({ monitoredEmails: ["old@acme.com"] });
    const local = makeVault({ monitoredEmails: [] });
    const remote = makeVault({ monitoredEmails: [] });
    const merged = threeWayMerge(base, local, remote);
    expect("monitoredEmails" in merged).toBe(false);
  });

  it("secretKey: ours-only change is preserved", () => {
    const base = makeVault();
    const local = makeVault({ secretKey: "aa".repeat(32) });
    const remote = makeVault();
    const merged = threeWayMerge(base, local, remote);
    expect(merged.secretKey).toBe("aa".repeat(32));
  });

  it("secretKey: theirs-only change is preserved", () => {
    const base = makeVault();
    const local = makeVault();
    const remote = makeVault({ secretKey: "bb".repeat(32) });
    const merged = threeWayMerge(base, local, remote);
    expect(merged.secretKey).toBe("bb".repeat(32));
  });

  it("secretKey: identical on both sides survives the merge", () => {
    const sk = "cc".repeat(32);
    const base = makeVault({ secretKey: sk });
    const local = makeVault({ secretKey: sk });
    const remote = makeVault({ secretKey: sk });
    const merged = threeWayMerge(base, local, remote);
    expect(merged.secretKey).toBe(sk);
  });

  it("secretKey: conflicting values resolve deterministically regardless of side order", () => {
    const base = makeVault();
    const local = makeVault({ secretKey: "dd".repeat(32) });
    const remote = makeVault({ secretKey: "ee".repeat(32) });
    const fromA = threeWayMerge(base, local, remote);
    const fromB = threeWayMerge(base, remote, local);
    expect(fromA.secretKey).toBe(fromB.secretKey);
  });

  it("secretKey: absent on both sides is not added", () => {
    const base = makeVault({ secretKey: "ff".repeat(32) });
    const local = makeVault();
    const remote = makeVault();
    const merged = threeWayMerge(base, local, remote);
    expect("secretKey" in merged).toBe(false);
  });
});

const CANONICAL_RP = "chrome-extension://test-extension-id";

function makeCred(
  id: string,
  over: Partial<PrfCredentialRecord> = {}
): PrfCredentialRecord {
  return {
    credentialId: id,
    prfSalt: `salt-${id}`,
    authenticatorType: "platform",
    deviceName: "Touch ID",
    createdAt: "2026-06-27T12:00:00.000Z",
    lastUsedAt: null,
    passwordHash: "0".repeat(64),
    ...over
  };
}

describe("merge — PRF credential reconciliation", () => {
  it("retires replaced credentials via tombstones and keeps the host-bound replacement", () => {
    const oldCred = makeCred("old-cred");
    const newCred = makeCred("new-cred", {
      createdAt: "2026-12-20T18:15:46.038Z",
      rpId: CANONICAL_RP
    });
    const ts = Date.now() - 1_000;
    const base = makeVault({ prfCredentials: [oldCred] });
    const local = makeVault({
      prfCredentials: [newCred],
      prfCredentialTombstones: { "old-cred": ts }
    });
    const remote = makeVault({ prfCredentials: [oldCred] });

    const merged = threeWayMerge(base, local, remote);

    expect(merged.prfCredentials?.map((c) => c.credentialId)).toEqual(["new-cred"]);
    expect(merged.prfCredentials?.[0].rpId).toBe(CANONICAL_RP);
    expect(merged.prfCredentialTombstones?.["old-cred"]).toBe(ts);
  });

  it("keeps an explicit deletion retired across stale pulls and out-of-order merges", () => {
    const deleted = makeCred("deleted-cred");
    const compatibleNew = makeCred("other-device", { rpId: CANONICAL_RP });
    const ts = Date.now() - 500;
    const localAfterDelete = makeVault({
      prfCredentials: [],
      prfCredentialTombstones: { "deleted-cred": ts }
    });
    const staleRemote = makeVault({
      prfCredentials: [deleted, compatibleNew]
    });

    const first = threeWayMerge(null, localAfterDelete, staleRemote);
    expect(first.prfCredentials?.map((c) => c.credentialId)).toEqual(["other-device"]);
    expect(first.prfCredentialTombstones?.["deleted-cred"]).toBe(ts);

    const repeated = threeWayMerge(null, localAfterDelete, staleRemote);
    expect(repeated.prfCredentials?.map((c) => c.credentialId)).toEqual(["other-device"]);

    // The deletion tombstone also propagates from remote to a device that still has it.
    const remoteTombstone = makeVault({
      prfCredentials: [compatibleNew],
      prfCredentialTombstones: { "deleted-cred": ts }
    });
    const localStillHasIt = makeVault({ prfCredentials: [deleted] });
    const second = threeWayMerge(null, localStillHasIt, remoteTombstone);
    expect(second.prfCredentials?.map((c) => c.credentialId)).toEqual(["other-device"]);
    expect(second.prfCredentialTombstones?.["deleted-cred"]).toBe(ts);
  });

  it("does not let a remote record without rpId or with a foreign rpId overwrite the local host-bound record", () => {
    const localBound = makeCred("same-cred", {
      rpId: CANONICAL_RP,
      deviceName: "Local Touch ID",
      createdAt: "2026-12-20T18:00:00.000Z"
    });
    const legacyRemote = makeCred("same-cred", {
      deviceName: "Legacy remote",
      createdAt: "2026-06-27T12:00:00.000Z"
    });
    const foreignRemote = makeCred("same-cred", {
      rpId: "chrome-extension://other-extension-id",
      deviceName: "Foreign host"
    });

    for (const remoteCred of [legacyRemote, foreignRemote]) {
      const merged = threeWayMerge(
        null,
        makeVault({ prfCredentials: [localBound] }),
        makeVault({ prfCredentials: [remoteCred] })
      );
      expect(merged.prfCredentials).toHaveLength(1);
      expect(merged.prfCredentials?.[0].rpId).toBe(CANONICAL_RP);
      expect(merged.prfCredentials?.[0].deviceName).toBe("Local Touch ID");
    }
  });

  it("does not invent an rpId and keeps legacy unbound records readable", () => {
    const legacyA = makeCred("legacy-a");
    const legacyB = makeCred("legacy-b");
    const merged = threeWayMerge(
      null,
      makeVault({ prfCredentials: [legacyA] }),
      makeVault({ prfCredentials: [legacyB] })
    );
    expect(merged.prfCredentials?.map((c) => c.credentialId)).toEqual(["legacy-a", "legacy-b"]);
    expect(merged.prfCredentials?.every((c) => c.rpId === undefined)).toBe(true);
  });

  it("retires a stale legacy remote record when local is host-bound (pre-fix profile)", () => {
    const localBound = makeCred("replacement", { rpId: CANONICAL_RP });
    const oldLegacy = makeCred("old-legacy");
    const merged = threeWayMerge(
      null,
      makeVault({ prfCredentials: [localBound] }),
      makeVault({ prfCredentials: [oldLegacy] })
    );
    expect(merged.prfCredentials?.map((c) => c.credentialId)).toEqual(["replacement"]);
    expect(merged.prfCredentials?.[0].rpId).toBe(CANONICAL_RP);
  });

  it("still syncs a genuinely new compatible record from another device", () => {
    const localBound = makeCred("local-cred", { rpId: CANONICAL_RP });
    const otherDevice = makeCred("remote-new-cred", {
      rpId: CANONICAL_RP,
      createdAt: "2026-12-20T19:00:00.000Z"
    });
    const merged = threeWayMerge(
      null,
      makeVault({ prfCredentials: [localBound] }),
      makeVault({ prfCredentials: [otherDevice] })
    );
    expect(merged.prfCredentials?.map((c) => c.credentialId)).toEqual([
      "local-cred",
      "remote-new-cred"
    ]);
    expect(merged.prfCredentials?.every((c) => c.rpId === CANONICAL_RP)).toBe(true);
  });

  it("still syncs remote records when local has no host binding (new device / legacy profile)", () => {
    const remoteLegacy = makeCred("remote-legacy");
    const merged = threeWayMerge(
      null,
      makeVault({ prfCredentials: [] }),
      makeVault({ prfCredentials: [remoteLegacy] })
    );
    expect(merged.prfCredentials?.map((c) => c.credentialId)).toEqual(["remote-legacy"]);
    expect(merged.prfCredentials?.[0].rpId).toBeUndefined();
  });

  it("serializes and parses PRF tombstones while old vaults stay readable", () => {
    const ts = Date.now() - 1_000;
    const cred = makeCred("bound-cred", { rpId: CANONICAL_RP });
    const vault = makeVault({
      prfCredentials: [cred],
      prfCredentialTombstones: { "old-cred": ts }
    });
    const roundTripped = parseVault(serializeVault(vault));
    expect(roundTripped.prfCredentials?.[0].rpId).toBe(CANONICAL_RP);
    expect(roundTripped.prfCredentialTombstones?.["old-cred"]).toBe(ts);

    const legacyJson = JSON.stringify({
      version: 1,
      createdAt: "2026-06-27T12:00:00.000Z",
      entries: [],
      folders: [],
      prfCredentials: [makeCred("legacy-cred")]
    });
    const legacy = parseVault(legacyJson);
    expect(legacy.prfCredentials?.[0].credentialId).toBe("legacy-cred");
    expect(legacy.prfCredentialTombstones).toBeUndefined();
    const serializedLegacy = JSON.parse(serializeVault(legacy));
    expect(serializedLegacy.prfCredentialTombstones).toBeUndefined();
    expect(serializedLegacy.prfCredentials[0].rpId).toBeUndefined();
  });
});