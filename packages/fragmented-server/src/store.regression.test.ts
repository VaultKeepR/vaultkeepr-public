import { describe, it, expect, beforeEach, afterAll, vi } from "vitest";
import { mkdtempSync, rmSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const TMP_DIR = mkdtempSync(join(tmpdir(), "vk-frag-store-regression-"));
process.env.VAULT_CID_STORE_DIR = TMP_DIR;

const FILENAME = "fragmented-manifests.json";
const filePath = join(TMP_DIR, FILENAME);

const hashA = "a".repeat(64);
const hashB = "b".repeat(64);

function entry(lookupIdHash: string, vaultCid: string, updatedAt: number) {
  return {
    version: 5 as const,
    lookupIdHash,
    vaultCid,
    threshold: 2,
    total: 3,
    partCids: { 0: "part-cid-0" },
    updatedAt
  };
}

afterAll(() => {
  delete process.env.VAULT_CID_STORE_DIR;
  rmSync(TMP_DIR, { recursive: true, force: true });
});

beforeEach(() => {
  if (existsSync(filePath)) rmSync(filePath, { force: true });
});

async function importFreshStore() {
  vi.resetModules();
  return await import("./store");
}

describe("store — régression: erreur de lecture/décodage", () => {
  it("ne doit jamais initialiser un cache vide qu'une sauvegarde ultérieure écraserait les manifestes existants", async () => {
    // Un fichier valide existe avec deux manifestes.
    const original = {
      [hashA]: entry(hashA, "cid-A", 1),
      [hashB]: entry(hashB, "cid-B", 2)
    };
    writeFileSync(filePath, JSON.stringify(original), "utf-8");

    // Une erreur de décodage survient (JSON corrompu).
    writeFileSync(filePath, "{ this is not valid json !!!", "utf-8");
    const corruptedBefore = readFileSync(filePath, "utf-8");

    const store = await importFreshStore();

    // La lecture en erreur ne doit PAS produire un cache vide silencieux.
    expect(() => store.getFragmentedStore()).toThrow();

    // Et surtout le fichier existant ne doit pas avoir été écrasé.
    expect(readFileSync(filePath, "utf-8")).toBe(corruptedBefore);
  });

  it("fichier absent au premier lancement -> cache vide autorisé (pas de régression)", async () => {
    // Aucun fichier: c'est le premier démarrage, un cache vide est légitime.
    const store = await importFreshStore();
    const map = store.getFragmentedStore();
    expect(map.size).toBe(0);
  });

  it("fichier valide -> cache chargé avec les entrées existantes", async () => {
    const original = {
      [hashA]: entry(hashA, "cid-A", 1),
      [hashB]: entry(hashB, "cid-B", 2)
    };
    writeFileSync(filePath, JSON.stringify(original), "utf-8");

    const store = await importFreshStore();
    const map = store.getFragmentedStore();
    expect(map.size).toBe(2);
    expect(map.get(hashA)?.vaultCid).toBe("cid-A");
    expect(map.get(hashB)?.vaultCid).toBe("cid-B");
  });
});
