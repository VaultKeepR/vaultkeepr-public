import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { installChromeMock, resetChromeMock, type MockChrome } from "../helpers/chrome-mock.js";
import { getHiddenWalletFromPassword } from "@vaultkeepr/core";
import { setupMessageHandlers } from "../../background-src/messaging.js";
import { getPassageStateCache } from "../../background-src/storage.js";

const PASSWORD = "unlock-read-test-password";

type Listener = (message: any, sender: any, sendResponse: (r?: unknown) => void) => boolean | void;

let mock: MockChrome;
let listeners: Listener[];
let urls: string[];

function jsonResponse(body: unknown) {
  return { ok: true, status: 200, json: async () => body };
}

function dispatch(message: unknown): Promise<any> {
  return new Promise((resolve) => {
    for (const listener of listeners) {
      if (listener(message, {}, resolve) === true) return;
    }
    resolve(undefined);
  });
}

beforeEach(() => {
  mock = installChromeMock();
  resetChromeMock(mock);
  listeners = [];
  urls = [];
  (mock.runtime.onMessage.addListener as ReturnType<typeof vi.fn>).mockImplementation((fn: Listener) => {
    listeners.push(fn);
  });
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: unknown) => {
      const url = String(input);
      urls.push(url);
      if (url.includes("config.json")) return jsonResponse({});
      if (url.includes("/api/vault-cid?")) return jsonResponse({ cid: null });
      return jsonResponse({});
    })
  );
  setupMessageHandlers();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("UNLOCK_FROM_IPFS on a key-less device", () => {
  it("reads the passage state of the password identity before it answers", async () => {
    const res = await Promise.race([
    dispatch({ type: "UNLOCK_FROM_IPFS", password: PASSWORD }),
    new Promise((resolve) => setTimeout(() => resolve("timeout"), 10000))]
    );
    expect(res).not.toBe("timeout");
    expect(res?.ok).toBe(false);

    const legacy = (await getHiddenWalletFromPassword(PASSWORD)).address.toLowerCase();
    expect(urls.some((u) => u.includes("/api/vault-cid?") && u.includes(`wallet=${legacy}`))).toBe(true);
    expect(await getPassageStateCache()).toEqual({ address: legacy, kind: "join_or_create" });
  });
});
