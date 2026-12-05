import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { installChromeMock, resetChromeMock, type MockChrome } from "../helpers/chrome-mock.js";
import { getHiddenWalletFromPassword } from "@vaultkeepr/core";
import { registerPassageHandlers, refreshKeylessPassageState } from "../../background-src/passage.js";
import {
  cacheSecretKeyInSession,
  getPassageStateCache,
  setCachedPassword,
  setPassageStateCache } from
"../../background-src/storage.js";

const PASSWORD = "passage-test-password";
const COMMITTED = "c3".repeat(32);
const EXTENSION_PAGE = { id: "test-extension-id" };
const CONTENT_SCRIPT = { id: "test-extension-id", tab: { id: 7 } };

type Reply = { ok: boolean; status?: number; body?: unknown } | "throw";

let mock: MockChrome;
let urls: string[];
let reply: Reply;

function jsonResponse(body: unknown, ok = true) {
  return { ok, status: ok ? 200 : 500, json: async () => body };
}

function stubNetwork() {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: unknown) => {
      const url = String(input);
      urls.push(url);
      if (url.includes("config.json")) return jsonResponse({});
      if (reply === "throw") throw new TypeError("Failed to fetch");
      return jsonResponse(reply.body, reply.ok);
    })
  );
}

async function legacyAddress(): Promise<string> {
  return (await getHiddenWalletFromPassword(PASSWORD)).address.toLowerCase();
}

function pointerGets() {
  return urls.filter((u) => u.includes("/api/vault-cid?"));
}

beforeEach(() => {
  mock = installChromeMock();
  resetChromeMock(mock);
  setCachedPassword(null);
  urls = [];
  reply = { ok: true, body: { cid: null } };
  stubNetwork();
});

afterEach(() => {
  vi.unstubAllGlobals();
  setCachedPassword(null);
});

describe("refreshKeylessPassageState (read-only, at unlock)", () => {
  it("reads the pointer of the password identity and caches pass_to_key", async () => {
    reply = { ok: true, body: { cid: "bafy-a", updatedAt: 1 } };
    expect(await refreshKeylessPassageState(PASSWORD)).toBe("pass_to_key");

    const gets = pointerGets();
    expect(gets).toHaveLength(1);
    expect(gets[0]).toContain(`wallet=${await legacyAddress()}`);
    expect(await getPassageStateCache()).toEqual({ address: await legacyAddress(), kind: "pass_to_key" });
  });

  it("maps a missing pointer to join_or_create and a moved pointer to pair_required", async () => {
    reply = { ok: true, body: { cid: null } };
    expect(await refreshKeylessPassageState(PASSWORD)).toBe("join_or_create");

    reply = { ok: true, body: { cid: "bafy-a", moved: true, movedTo: "0x0000000000000000000000000000000000000001" } };
    expect(await refreshKeylessPassageState(PASSWORD)).toBe("pair_required");
    expect((await getPassageStateCache())?.kind).toBe("pair_required");
  });

  it("leaves the state unknown on an HTTP error, and clears any earlier state", async () => {
    await setPassageStateCache({ address: await legacyAddress(), kind: "pass_to_key" });
    reply = { ok: false, body: {} };
    expect(await refreshKeylessPassageState(PASSWORD)).toBe("unknown");
    expect(await getPassageStateCache()).toBeNull();
  });

  it("leaves the state unknown on a network failure, and never throws", async () => {
    reply = "throw";
    await expect(refreshKeylessPassageState(PASSWORD)).resolves.toBe("unknown");
    expect(await getPassageStateCache()).toBeNull();
  });
});

describe("PASSAGE_STATE and PASSAGE_RUN handlers", () => {
  function handlers() {
    const dispatch = new Map<string, (msg: unknown, sender: unknown, send: (r: unknown) => void) => boolean>();
    registerPassageHandlers(dispatch);
    return (type: string, sender: unknown) =>
    new Promise<any>((resolve) => {
      const handler = dispatch.get(type);
      if (!handler) throw new Error(`no handler for ${type}`);
      handler({ type }, sender, resolve);
    });
  }

  it("rejects both messages from content scripts", async () => {
    const send = handlers();
    expect(await send("PASSAGE_STATE", CONTENT_SCRIPT)).toEqual({ ok: false, error: "forbidden" });
    expect(await send("PASSAGE_RUN", CONTENT_SCRIPT)).toEqual({ ok: false, error: "forbidden" });
  });

  it("PASSAGE_RUN is refused while PASSAGE_ENABLED is false", async () => {
    const send = handlers();
    expect(await send("PASSAGE_RUN", EXTENSION_PAGE)).toEqual({ ok: false, error: "disabled" });
    expect(pointerGets()).toEqual([]);
  });

  it("PASSAGE_STATE reports locked without the password, and ready on a keyed device", async () => {
    const send = handlers();
    expect(await send("PASSAGE_STATE", EXTENSION_PAGE)).toEqual({ ok: false, error: "locked" });

    await cacheSecretKeyInSession(COMMITTED);
    expect(await send("PASSAGE_STATE", EXTENSION_PAGE)).toEqual({ ok: true, state: "ready" });
    expect(pointerGets()).toEqual([]);
  });

  it("PASSAGE_STATE answers from the cache for the same account, without a network read", async () => {
    setCachedPassword(PASSWORD);
    await setPassageStateCache({ address: await legacyAddress(), kind: "pass_to_key" });
    const send = handlers();
    expect(await send("PASSAGE_STATE", EXTENSION_PAGE)).toEqual({ ok: true, state: "pass_to_key" });
    expect(pointerGets()).toEqual([]);
  });

  it("PASSAGE_STATE reads the network when nothing is cached, and reports unavailable on failure", async () => {
    setCachedPassword(PASSWORD);
    reply = "throw";
    const send = handlers();
    expect(await send("PASSAGE_STATE", EXTENSION_PAGE)).toEqual({ ok: false, error: "unavailable" });
    expect(pointerGets()).toHaveLength(1);
  });
});
