import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { mkdtempSync, rmSync, readFileSync, writeFileSync, existsSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { toHex } from "viem";
import { privateKeyToAccount } from "viem/accounts";

const TMP_DIR = mkdtempSync(join(tmpdir(), "vk-frag-route-sec-"));
process.env.VAULT_CID_STORE_DIR = TMP_DIR;

const FILENAME = "fragmented-manifests.json";
const filePath = join(TMP_DIR, FILENAME);

// --- IPFS mock avec capture des corps envoyés ---
const ipfsSent: string[] = [];
let ipfsCounter = 0;
vi.stubGlobal("fetch", vi.fn(async (_url: string, init?: { body?: Uint8Array }) => {
  ipfsCounter += 1;
  if (init?.body) ipfsSent.push(Buffer.from(init.body).toString("utf8"));
  return new Response(JSON.stringify({ Hash: `bafy-synth-${ipfsCounter}` }), { status: 200 });
}));

// --- Capture de tous les logs ---
const logs: string[] = [];
for (const m of ["log", "info", "warn", "error", "debug"] as const) {
  vi.spyOn(console, m).mockImplementation((...a: unknown[]) => {
    logs.push(a.map((x) => { try { return typeof x === "string" ? x : JSON.stringify(x); } catch { return String(x); } }).join(" "));
  });
}

afterAll(() => {
  delete process.env.VAULT_CID_STORE_DIR;
  rmSync(TMP_DIR, { recursive: true, force: true });
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

import { POST } from "./route";

const WALLET = privateKeyToAccount(toHex(BigInt(101), { size: 32 }));
const msgFor = (addr: string) => `VaultKeepR Fragmented Setup:${addr.toLowerCase()}`;
const H = (c: string) => c.repeat(64);
const SENTINEL = (x: string) => `SENTINEL_PLAINTEXT_${x}_9f3a7c`;

let ipCounter = 0;
function mkReq(body: unknown, ip?: string) {
  ipCounter += 1;
  const useIp = ip ?? `10.60.${Math.floor(ipCounter / 250)}.${ipCounter % 250}`;
  return new Request("https://app.vaultkeepr.xyz/api/fragmented/setup", {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "content-type": "application/json", "cf-connecting-ip": useIp }
  });
}

async function signedBody(over: Record<string, unknown> = {}) {
  const signature = await WALLET.signMessage({ message: msgFor(WALLET.address) });
  return {
    walletAddress: WALLET.address,
    signature,
    lookupIdHash: H("a"),
    encryptedVault: JSON.stringify({ ciphertext: "cv", nonce: "n" }),
    encryptedParts: [{ version: 1, fragmentIndex: 0, ciphertext: "c", nonce: "n" }],
    threshold: 2,
    total: 3,
    ...over
  };
}

function readStore(): string {
  return existsSync(filePath) ? readFileSync(filePath, "utf-8") : "";
}

function allArtifacts(): string {
  return readdirSync(TMP_DIR).map((f) => {
    try { return `${f}:::${readFileSync(join(TMP_DIR, f), "utf-8")}`; } catch { return f; }
  }).join("\n");
}

describe("route — M8: validation lookupIdHash (formes invalides rejetées avant IPFS/store)", () => {
  const bad = [
    "", "abc", "A".repeat(64), "g".repeat(64),
    "a".repeat(63), "a".repeat(65),
    "__proto__", "constructor",
    "../../etc/passwd".padEnd(64, "a"),
    "a".repeat(63) + "\n"
  ];
  for (const v of bad) {
    it(`rejette ${JSON.stringify(v).slice(0, 40)} -> 400, rien persisté, 0 appel IPFS`, async () => {
      const beforeIpfs = ipfsSent.length;
      const beforeStore = readStore();
      const body = await signedBody({ lookupIdHash: v });
      const res = await POST(mkReq(body));
      expect(res.status).toBe(400);
      expect(readStore()).toBe(beforeStore);
      expect(ipfsSent.length).toBe(beforeIpfs);
    });
  }
});

describe("route — M9/M12/M13: zéro-knowledge (sentinelles absentes du store, logs, réponses)", () => {
  it("M9: le plaintext chiffré n'apparaît pas dans le fichier store (seuls les CIDs)", async () => {
    const body = await signedBody({
      lookupIdHash: H("1"),
      encryptedVault: JSON.stringify({ ciphertext: SENTINEL("vault_ct"), nonce: SENTINEL("vault_nonce") }),
      encryptedParts: [{ version: 1, fragmentIndex: 0, ciphertext: SENTINEL("part_ct"), nonce: SENTINEL("part_nonce") }]
    });
    const res = await POST(mkReq(body));
    expect(res.status).toBe(200);
    const store = readStore();
    expect(store).not.toContain("SENTINEL_PLAINTEXT_");
    const resText = await res.text();
    expect(resText).not.toContain("SENTINEL_PLAINTEXT_");
    // Les champs du manifeste stocké sont uniquement des métadonnées/CIDs.
    const parsed = JSON.parse(store);
    const keys = Object.keys(Object.values(parsed)[0] as object).sort();
    expect(keys).toEqual(["lookupIdHash", "partCids", "threshold", "total", "updatedAt", "vaultCid", "version"]);
  });

  it("M12: en cas d'erreur IPFS, le corps de la requête n'apparaît pas dans les logs", async () => {
    const realFetch = globalThis.fetch;
    vi.stubGlobal("fetch", vi.fn(async () => new Response("ipfs down", { status: 500 })));
    logs.length = 0;
    const body = await signedBody({
      lookupIdHash: H("2"),
      encryptedVault: JSON.stringify({ ciphertext: SENTINEL("errpath_vault") }),
      encryptedParts: [{ version: 1, fragmentIndex: 0, ciphertext: SENTINEL("errpath_part"), nonce: "n" }]
    });
    const res = await POST(mkReq(body));
    vi.stubGlobal("fetch", realFetch);
    expect(res.status).toBe(500);
    expect(logs.join("\n")).not.toContain("SENTINEL_PLAINTEXT_");
  });

  it("M13: en cas d'erreur, la réponse ne renvoie pas le corps de la requête", async () => {
    const realFetch = globalThis.fetch;
    vi.stubGlobal("fetch", vi.fn(async () => new Response("ipfs down", { status: 500 })));
    const body = await signedBody({
      lookupIdHash: H("3"),
      encryptedVault: JSON.stringify({ ciphertext: SENTINEL("echo_vault") }),
      encryptedParts: [{ version: 1, fragmentIndex: 0, ciphertext: SENTINEL("echo_part"), nonce: "n" }]
    });
    const res = await POST(mkReq(body));
    vi.stubGlobal("fetch", realFetch);
    expect(res.status).toBe(500);
    const text = await res.text();
    expect(text).not.toContain("SENTINEL_PLAINTEXT_");
    expect(text).not.toContain("echo_vault");
    expect(text).not.toContain("echo_part");
  });

  it("les sentinelles dans les champs d'auth n'apparaissent ni dans la réponse ni dans les logs", async () => {
    logs.length = 0;
    const body = await signedBody({
      walletAddress: SENTINEL("addr"),
      signature: SENTINEL("sig"),
      lookupIdHash: SENTINEL("lookup")
    });
    const res = await POST(mkReq(body));
    expect([400, 403]).toContain(res.status);
    expect(await res.text()).not.toContain("SENTINEL_PLAINTEXT_");
    expect(logs.join("\n")).not.toContain("SENTINEL_PLAINTEXT_");
  });
});

describe("route — M10: limite de débit (4e requête même IP -> 429)", () => {
  it("3 requêtes OK puis 429 sur la 4e depuis la même IP", async () => {
    const ip = "10.99.88.77";
    const codes: number[] = [];
    for (let i = 0; i < 5; i++) {
      const body = await signedBody({ lookupIdHash: H("4") });
      const res = await POST(mkReq(body, ip));
      codes.push(res.status);
    }
    expect(codes.slice(0, 3).every((c) => c !== 429)).toBe(true);
    expect(codes[3]).toBe(429);
  });
});

describe("route — concurrence en processus (mutex) : requêtes parallèles sérialisées", () => {
  it("N POST parallèles même clé : 1 entrée finale, 0 perte, mutex libéré", async () => {
    const K = H("8");
    // Nettoyer le store pour ce test.
    rmSync(filePath, { force: true });
    const N = 10;
    const bodies = await Promise.all(
      Array.from({ length: N }, () => signedBody({ lookupIdHash: K }))
    );
    const results = await Promise.all(bodies.map((b) => POST(mkReq(b))));
    // Toutes ont réussi (la section critique est courte, pas de timeout).
    expect(results.every((r) => r.status === 200)).toBe(true);
    // Le store contient exactement 1 entrée pour cette clé.
    const data = JSON.parse(readStore());
    expect(Object.keys(data)).toHaveLength(1);
    expect(data[K]).toBeDefined();
    // Aucun fichier de verrou résiduel.
    expect(readdirSync(TMP_DIR).filter((f) => f.endsWith(".lock") || f.includes(".takeover-"))).toHaveLength(0);
  });

  it("POST parallèles clés distinctes : toutes persistées (mutex ne sérialise pas inutilement)", async () => {
    const keys = [H("9"), H("d"), H("e")];
    const bodies = await Promise.all(keys.map((k) => signedBody({ lookupIdHash: k })));
    const results = await Promise.all(bodies.map((b) => POST(mkReq(b))));
    expect(results.every((r) => r.status === 200)).toBe(true);
    const data = JSON.parse(readStore());
    for (const k of keys) expect(data[k]).toBeDefined();
  });
});

describe("route — MU14/MU15 : mapping 503 et corps générique zéro-knowledge", () => {
  it("MU14 : FragmentedStoreBusyError est mappé en 503 (pas 500)", async () => {
    vi.resetModules();
    vi.doMock("./store", async (orig) => {
      const real = await orig<typeof import("./store")>();
      return {
        ...real,
        updateFragmentedStore: async () => {
          throw new real.FragmentedStoreBusyError();
        }
      };
    });
    const { POST: mockPost } = await import("./route");
    const body = await signedBody({ lookupIdHash: H("5") });
    const res = await mockPost(mkReq(body));
    expect(res.status).toBe(503);
    vi.doUnmock("./store");
    vi.resetModules();
  });

  it("MU15 : le corps 503 est générique, sans message d'erreur, chemin, pid ni jeton", async () => {
    vi.resetModules();
    vi.doMock("./store", async (orig) => {
      const real = await orig<typeof import("./store")>();
      return {
        ...real,
        updateFragmentedStore: async () => {
          const err = new real.FragmentedStoreBusyError();
          // Simuler une mutation MU15 : le message contient des détails sensibles.
          (err as Error).message = `verrou détenu par pid=424242 token=SENTINEL_TOKEN_xyz chemin=${TMP_DIR}`;
          throw err;
        }
      };
    });
    const { POST: mockPost } = await import("./route");
    logs.length = 0;
    const body = await signedBody({
      lookupIdHash: H("6"),
      encryptedVault: JSON.stringify({ ciphertext: SENTINEL("p503_vault") })
    });
    const res = await mockPost(mkReq(body));
    const text = await res.text();
    expect(res.status).toBe(503);
    // Corps exactement générique, quelle que soit la message de l'erreur interne.
    expect(JSON.parse(text)).toEqual({ error: "Service temporairement indisponible" });
    // Aucune fuite : jeton, pid, chemin, stack, message d'erreur interne.
    for (const needle of ["SENTINEL_TOKEN", "424242", "lock", "verrou", "stack", TMP_DIR, "pid", "token", "FragmentedStore", "SENTINEL_PLAINTEXT"]) {
      expect(text.toLowerCase()).not.toContain(needle.toLowerCase());
    }
    expect(logs.join("\n")).not.toContain("SENTINEL_TOKEN");
    expect(logs.join("\n")).not.toContain("SENTINEL_PLAINTEXT");
    vi.doUnmock("./store");
    vi.resetModules();
  });
});

describe("route — MU16 : écriture rejetée (D2) renvoie l'entrée existante", () => {
  it("MU16 : une écriture plus ancienne rejetée retourne result.entry (l'existant), pas la nouvelle", async () => {
    const K = H("7");
    const newer = Date.now() + 60_000;
    // Pré-remplir le store avec une entrée plus récente.
    writeFileSync(filePath, JSON.stringify({
      [K]: { version: 5, lookupIdHash: K, vaultCid: "cid-SEEDED-NEWER", threshold: 2, total: 3, partCids: { 0: "seed-part" }, updatedAt: newer }
    }), "utf-8");
    const before = readFileSync(filePath, "utf-8");

    // POST avec un updatedAt serveur (Date.now()) qui sera inférieur au seeded.
    // Le store rejette l'écriture et retourne l'entrée existante.
    const body = await signedBody({ lookupIdHash: K });
    const res = await POST(mkReq(body));
    expect(res.status).toBe(200);
    const json = await res.json();
    // MU16 : si la route ignorait result.entry et renvoiyait le manifeste qu'elle
    // a construit, vaultCid serait un CID IPFS frais (bafy-synth-*), pas le seeded.
    expect(json.manifest.vaultCid).toBe("cid-SEEDED-NEWER");
    // Le store est inchangé.
    expect(readFileSync(filePath, "utf-8")).toBe(before);
    // Pas de fuite de sentinelle.
    expect(JSON.stringify(json)).not.toContain("SENTINEL_PLAINTEXT_");
  });
});
