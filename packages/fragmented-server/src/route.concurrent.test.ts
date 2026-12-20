import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { mkdtempSync, rmSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { toHex } from "viem";
import { privateKeyToAccount } from "viem/accounts";

const TMP_DIR = mkdtempSync(join(tmpdir(), "vk-frag-setup-concurrent-"));
process.env.VAULT_CID_STORE_DIR = TMP_DIR;

const FILENAME = "fragmented-manifests.json";
const filePath = join(TMP_DIR, FILENAME);

// Mock IPFS add: retourne un CID synthétique deterministe par appel.
let ipfsCounter = 0;
vi.stubGlobal("fetch", vi.fn(async () => {
  ipfsCounter += 1;
  return new Response(JSON.stringify({ Hash: `bafy-synthetic-${ipfsCounter}` }), { status: 200 });
}));

afterAll(() => {
  delete process.env.VAULT_CID_STORE_DIR;
  rmSync(TMP_DIR, { recursive: true, force: true });
  vi.unstubAllGlobals();
});

import { POST } from "./route";

const LEGACY = privateKeyToAccount(toHex(BigInt(12), { size: 32 }));
const messageFor = (addr: string) => `VaultKeepR Fragmented Setup:${addr.toLowerCase()}`;

function validBody(over: Record<string, unknown> = {}) {
  return {
    encryptedVault: JSON.stringify({ ciphertext: "cv", nonce: "n" }),
    encryptedParts: [{ version: 1, fragmentIndex: 0, ciphertext: "c", nonce: "n" }],
    threshold: 2,
    total: 3,
    ...over
  };
}

let ipCounter = 0;
async function post(body: unknown) {
  ipCounter += 1;
  const req = new Request("https://app.vaultkeepr.xyz/api/fragmented/setup", {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "content-type": "application/json", "cf-connecting-ip": `10.9.0.${ipCounter}` }
  });
  return POST(req);
}

function readStoreFile(): Record<string, unknown> {
  return JSON.parse(readFileSync(filePath, "utf-8")) as Record<string, unknown>;
}

describe("fragmented setup — régression: mise à jour concurrente", () => {
  it("une écriture concurrente externe ne doit pas être perdue lors d'un setup ultérieur", async () => {
    const hashA = "c".repeat(64);
    const hashB = "d".repeat(64);
    const hashC = "e".repeat(64);

    // Setup 1: crée l'entrée A via la route.
    const sigA = await LEGACY.signMessage({ message: messageFor(LEGACY.address) });
    const resA = await post(validBody({
      lookupIdHash: hashA,
      walletAddress: LEGACY.address,
      signature: sigA
    }));
    expect(resA.status).toBe(200);
    expect(readStoreFile()[hashA]).toBeDefined();

    // Un AUTRE processus écrit l'entrée B directement dans le fichier
    // (simulation d'un writer concurrent inter-processus).
    const onDisk = readStoreFile();
    onDisk[hashB] = {
      version: 5,
      lookupIdHash: hashB,
      vaultCid: "bafy-external-writer",
      threshold: 2,
      total: 3,
      partCids: { 0: "bafy-external-part" },
      updatedAt: Date.now()
    };
    writeFileSync(filePath, JSON.stringify(onDisk), "utf-8");

    // Setup 2: crée l'entrée C via la route. Le chemin de persistance doit
    // relire la version courante du fichier sous verrou avant d'écrire,
    // sinon l'entrée B (connue seulement sur disque) est écrasée.
    const sigC = await LEGACY.signMessage({ message: messageFor(LEGACY.address) });
    const resC = await post(validBody({
      lookupIdHash: hashC,
      walletAddress: LEGACY.address,
      signature: sigC
    }));
    expect(resC.status).toBe(200);

    const final = readStoreFile();
    expect(final[hashA]).toBeDefined();
    expect(final[hashB]).toBeDefined(); // ne doit pas être perdu
    expect(final[hashC]).toBeDefined();
  });
});
