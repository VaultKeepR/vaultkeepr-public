import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { mkdtemp, readFile, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  buildPairPayload,
  derivePairSecret,
  encryptForPair,
  type PairPayload
} from "@vaultkeepr/core";
import { setIpfsGateways } from "@vaultkeepr/ipfs";
import { runAdd, runGet, runList, runStatus, runSync } from "../commands";
import { configPaths, ensurePrivateDir } from "../config";
import { loadIdentity, type IdentityKeychain } from "../identity";
import { openVaultPayload } from "../vault-codec";
import { runPair } from "../pairing";
import { newPairKeypair } from "../transport";
import { captureIO, entry, fakeVault } from "./helpers";

/**
 * End-to-end run of the whole CLI against a LOCAL MOCK of the two existing
 * services (pair relay + vault-cid/IPFS upload + gateway). It proves the
 * request shapes, the signature presence, the publish/merge round-trip and the
 * command surface. It does NOT prove the real server accepts these requests
 * (no paired phone / account available on this box) — see README limits.
 */
const CID_PREFIX = "bafybeieoqcf2kw4txmkjum5itiwmtv6h4vsi7gw7nefgav5joua4lxaf";
const CID_ALPHABET = "abcdefghijklmnopqrstuvwxyz234567";
const CID_ZERO_TAIL = "aeimquy4";

function syntheticCid(n: number): string {
  return CID_PREFIX + CID_ALPHABET[n % 32] + CID_ZERO_TAIL[Math.floor(n / 32) % 8];
}

class MemoryKeychain implements IdentityKeychain {
  readonly secrets = new Map<string, string>();

  async probe(): Promise<void> {}
  async get(account: string): Promise<string | null> {
    return this.secrets.get(account) ?? null;
  }
  async set(account: string, secret: string): Promise<void> {
    this.secrets.set(account, secret);
  }
  async delete(account: string): Promise<boolean> {
    return this.secrets.delete(account);
  }
}

interface MockState {
  pairSession: { sessionId: string; expiresAt: number } | null;
  payload: PairPayload | null;
  polls: number;
  cid: string | null;
  blobs: Map<string, string>;
  uploads: number;
  pointerWrites: number;
  proofs: string[];
  problems: string[];
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => chunks.push(chunk));
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

function json(res: ServerResponse, status: number, body: unknown): void {
  const text = JSON.stringify(body);
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(text);
}

function isDatedProof(message: string, action: string): boolean {
  // The account address is EIP-55 checksummed in the message, as viem signs it.
  return new RegExp(`^VaultKeepR:0x[0-9a-fA-F]{40}:${escapeRegExp(action)}:\\d{1,16}$`).test(message);
}

/** Values interpolated into a pattern are escaped, never trusted as pattern text. */
function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function isDatedCidUpdate(message: string, cid: string): boolean {
  return new RegExp(`^VaultKeepR CID Update:${escapeRegExp(cid)}:\\d{1,16}$`).test(message);
}

async function startMock(): Promise<{ server: Server; state: MockState; url: string }> {
  const state: MockState = {
    pairSession: null,
    payload: null,
    polls: 0,
    cid: null,
    blobs: new Map(),
    uploads: 0,
    pointerWrites: 0,
    proofs: [],
    problems: []
  };
  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    try {
      if (req.method === "POST" && url.pathname === "/api/pair") {
        const body = JSON.parse(await readBody(req)) as {
          publicKeyHex?: string;
          mode?: string;
        };
        if (body.mode !== "receive" || !body.publicKeyHex) {
          state.problems.push("pair: mode/publicKey missing");
          return json(res, 400, { error: "bad pair request" });
        }
        const phone = newPairKeypair();
        const secret = derivePairSecret(phone.privateKey, body.publicKeyHex);
        const payload = buildPairPayload(
          fakeVault([entry({ id: "remote-1", title: "Remote entry", password: "remote-secret" })]),
          "e2e-vault-password",
          "password"
        );
        state.payload = payload;
        state.pairSession = {
          sessionId: "sess-e2e-0123456789",
          expiresAt: Date.now() + 60_000
        };
        state.blobs.set("phonePayload", encryptForPair(JSON.stringify(payload), secret));
        state.blobs.set("phoneKey", phone.publicKeyHex);
        return json(res, 200, state.pairSession);
      }

      const statusMatch = url.pathname.match(/^\/api\/pair\/([^/]+)\/status$/);
      if (req.method === "GET" && statusMatch) {
        if (!state.pairSession || statusMatch[1] !== state.pairSession.sessionId) {
          return json(res, 404, { error: "unknown" });
        }
        state.polls++;
        if (state.polls < 2) return json(res, 200, { completed: false });
        return json(res, 200, {
          completed: true,
          sourcePublicKeyHex: state.blobs.get("phoneKey"),
          encryptedPayload: state.blobs.get("phonePayload")
        });
      }

      if (req.method === "GET" && url.pathname === "/api/vault-cid") {
        if (!url.searchParams.get("wallet")) {
          state.problems.push("pointer read: wallet missing");
          return json(res, 400, { error: "wallet" });
        }
        const message = url.searchParams.get("message") ?? "";
        state.proofs.push(message);
        if (!isDatedProof(message, "read")) {
          state.problems.push(`pointer read: bad proof '${message.slice(0, 20)}'`);
          return json(res, 401, { error: "proof" });
        }
        return json(res, 200, { cid: state.cid });
      }

      if (req.method === "POST" && url.pathname === "/api/vault-cid") {
        const body = JSON.parse(await readBody(req)) as {
          walletAddress?: string;
          cid?: string;
          message?: string;
          signature?: string;
        };
        state.proofs.push(body.message ?? "");
        if (!body.cid || !isDatedCidUpdate(body.message ?? "", body.cid)) {
          state.problems.push("pointer write: bad dated cid update");
          return json(res, 401, { error: "proof" });
        }
        if (!body.signature) state.problems.push("pointer write: signature missing");
        state.cid = body.cid;
        state.pointerWrites++;
        return json(res, 200, { ok: true });
      }

      if (req.method === "POST" && url.pathname === "/api/ipfs/upload") {
        const body = JSON.parse(await readBody(req)) as {
          encryptedPayload?: string;
          pointerWrite?: boolean;
          message?: string;
          signature?: string;
        };
        if (!body.encryptedPayload) {
          state.problems.push("upload: payload missing");
          return json(res, 400, { error: "payload" });
        }
        if (body.pointerWrite !== false) state.problems.push("upload: pointerWrite must be false");
        if (!isDatedProof(body.message ?? "", "upload")) {
          state.problems.push("upload: bad proof");
          return json(res, 401, { error: "proof" });
        }
        if (!body.signature) state.problems.push("upload: signature missing");
        state.uploads++;
        const cid = syntheticCid(state.uploads);
        state.blobs.set(cid, body.encryptedPayload);
        return json(res, 200, { cid });
      }

      const gateway = url.pathname.match(/^\/ipfs\/(.+)$/);
      if (req.method === "GET" && gateway) {
        const blob = state.blobs.get(gateway[1]);
        if (blob === undefined) {
          res.writeHead(404);
          return res.end();
        }
        res.writeHead(200, { "Content-Type": "text/plain" });
        return res.end(blob);
      }

      json(res, 404, { error: "not found" });
    } catch (error) {
      state.problems.push(`mock threw: ${error instanceof Error ? error.message : String(error)}`);
      json(res, 500, { error: "mock failure" });
    }
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (address === null || typeof address === "string") throw new Error("no port");
  return { server, state, url: `http://127.0.0.1:${address.port}` };
}

describe("CLI e2e against a local mock of the existing services", () => {
  let mock: { server: Server; state: MockState; url: string };
  let configDir: string;

  beforeAll(async () => {
    mock = await startMock();
    setIpfsGateways([`${mock.url}/ipfs`]);
    configDir = await mkdtemp(join(tmpdir(), "vk-cli-e2e-"));
    await ensurePrivateDir(configDir);
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => mock.server.close(() => resolve()));
  });

  it("pairs, lists, adds an API entry, publishes it, and re-reads it as a peer", async () => {
    const io = captureIO();
    // In-memory keychain so the e2e flow exercises protected v2 storage without
    // touching the real OS keychain or paying an Argon2id unlock per command.
    const identity = { keychain: new MemoryKeychain(), storage: "os-keychain" as const, env: {} };
    const pairCode = await runPair({
      apiBase: mock.url,
      configDir,
      io,
      identity,
      renderQr: async () => "[qr]",
      pollIntervalMs: 5
    });
    expect(pairCode).toBe(0);
    expect(io.outText.join("")).toContain("Paired");

    const paths = configPaths(configDir);
    const loadedIdentity = await loadIdentity(paths.identityPath, identity);
    expect(loadedIdentity).not.toBeNull();
    expect(loadedIdentity?.masterPassword).toBe("e2e-vault-password");
    const identityFile = JSON.parse(await readFile(paths.identityPath, "utf8"));
    expect(identityFile.version).toBe(2);
    expect(identityFile.secretStorage.kind).toBe("os-keychain");
    for (const filename of await readdir(configDir)) {
      const content = await readFile(join(configDir, filename), "utf8");
      expect(content).not.toContain("e2e-vault-password");
      expect(content).not.toContain('"masterPassword"');
      expect(content).not.toContain('"secretKey"');
    }

    // 1. List: remote vault arrived through the sealed pair payload.
    const listIo = captureIO();
    expect(
      await runList({ configDir, io: listIo, identity, transport: undefined, colors: false })
    ).toBe(0);
    const listText = listIo.outText.join("");
    expect(listText).toContain("Remote entry");
    expect(listText).not.toContain("remote-secret");

    // 2. Get: the value reaches the clipboard path (injected), never the output.
    const getIo = captureIO();
    let copied = "";
    expect(
      await runGet({
        configDir,
        io: getIo,
        identity,
        query: "Remote entry",
        colors: false,
        copy: async (text) => {
          copied = text;
          return { ok: true, bin: "wl-copy" };
        }
      })
    ).toBe(0);
    expect(copied).toBe("remote-secret");
    expect(getIo.outText.join("")).not.toContain("remote-secret");

    // 3. Add an API key through the form: it must be uploaded and pointer-published.
    const addIo = captureIO();
    const answers = ["OpenRouter", "sk-or-e2e", "https://openrouter.ai", ""];
    expect(
      await runAdd({
        configDir,
        io: addIo,
        identity,
        kind: "api",
        colors: false,
        askFn: async () => answers.shift() ?? ""
      })
    ).toBe(0);
    expect(mock.state.uploads).toBe(1);
    expect(mock.state.pointerWrites).toBe(1);
    expect(addIo.outText.join("")).toContain("OpenRouter added");
    expect(addIo.outText.join("")).not.toContain("sk-or-e2e");

    // 4. The published blob is a normal vault payload: another client opens it.
    const identityLoaded = await loadIdentity(paths.identityPath, identity);
    const published = mock.state.blobs.get(syntheticCid(1)) ?? "";
    const opened = await openVaultPayload(published, identityLoaded!);
    const apiEntry = opened.vault.entries.find((item) => item.id !== "remote-1");
    expect(apiEntry?.title).toBe("OpenRouter");
    expect(apiEntry?.password).toBe("sk-or-e2e");
    expect(opened.vault.entries.some((item) => item.id === "remote-1")).toBe(true);

    // 5. Status reports the account, the sync state and the remote pointer.
    const statusIo = captureIO();
    expect(await runStatus({ configDir, io: statusIo, identity, colors: false })).toBe(0);
    const statusText = statusIo.outText.join("");
    const cid1 = syntheticCid(1);
    expect(statusText).toContain(`${cid1.slice(0, 8)}…${cid1.slice(-6)}`);
    expect(statusText).toContain("up to date");

    // 6. A sync pass keeps everything consistent and publishes nothing new when clean.
    const syncIo = captureIO();
    expect(await runSync({ configDir, io: syncIo, identity, once: true })).toBe(0);
    expect(syncIo.outText.join("")).toContain("sync:");

    expect(mock.state.problems).toEqual([]);
    expect(mock.state.proofs.every((proof) => proof.startsWith("VaultKeepR"))).toBe(true);
  });
});