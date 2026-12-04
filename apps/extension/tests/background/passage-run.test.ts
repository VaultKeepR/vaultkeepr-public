import { describe, it, expect, beforeEach, vi } from "vitest";

// Enabled for this file only: PASSAGE_ENABLED stays false in the product. runPassageWith is replaced by
// a driver that performs the real activation callback (env.activate) and the real pending storage.
vi.mock("@vaultkeepr/smart-account", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@vaultkeepr/smart-account")>();
  return { ...actual, PASSAGE_ENABLED: true, runPassageWith: vi.fn() };
});

import { runPassageWith } from "@vaultkeepr/smart-account";
import { installChromeMock, resetChromeMock, type MockChrome } from "../helpers/chrome-mock.js";
import { registerPassageHandlers } from "../../background-src/passage.js";
import {
  STORAGE_KEYS,
  cacheSecretKeyInSession,
  isCommittedSecretKeyStored,
  pendingSecretKeyStorage,
  setCachedPassword } from
"../../background-src/storage.js";

const PASSWORD = "passage-run-test-password";
const PENDING = "7e".repeat(32);
const COMMITTED = "c3".repeat(32);
const EXTENSION_PAGE = { id: "test-extension-id" };

type Driver = (env: any, hasSecretKey: boolean) => Promise<unknown>;

let mock: MockChrome;

function runPassage(): Promise<any> {
  const dispatch = new Map<string, (msg: unknown, sender: unknown, send: (r: unknown) => void) => boolean>();
  registerPassageHandlers(dispatch);
  return new Promise((resolve) => {
    dispatch.get("PASSAGE_RUN")!({ type: "PASSAGE_RUN" }, EXTENSION_PAGE, resolve);
  });
}

function driver(impl: Driver) {
  vi.mocked(runPassageWith).mockImplementation(impl as any);
}

beforeEach(() => {
  mock = installChromeMock();
  resetChromeMock(mock);
  vi.mocked(runPassageWith).mockReset();
  setCachedPassword(PASSWORD);
});

describe("PASSAGE_RUN with the passage enabled (driver replaced)", () => {
  it("activates the pending key, clears it, and reports moved", async () => {
    driver(async (env) => {
      await env.pending.write(PENDING);
      await env.activate(PENDING);
      await env.pending.clear();
      return { status: "moved", smartAccount: "0x0000000000000000000000000000000000000001" };
    });

    expect(await runPassage()).toEqual({ ok: true, status: "moved" });
    expect(await isCommittedSecretKeyStored(PENDING)).toBe(true);
    expect(await pendingSecretKeyStorage.read()).toBeNull();
  });

  it("keeps the pending key when the committed copy cannot be stored", async () => {
    const realSet = mock.storage.local.set;
    mock.storage.local.set = (items: Record<string, unknown>, cb?: () => void) => {
      if (STORAGE_KEYS.SECRET_KEY in items) return Promise.reject(new Error("quota"));
      return realSet(items, cb);
    };
    driver(async (env) => {
      await env.pending.write(PENDING);
      await env.activate(PENDING);
      await env.pending.clear();
      return { status: "moved" };
    });

    expect(await runPassage()).toEqual({ ok: false, error: "failed" });
    expect(await isCommittedSecretKeyStored(PENDING)).toBe(false);
    expect(await pendingSecretKeyStorage.read()).toBe(PENDING);
    expect(mock.storage.session._store[STORAGE_KEYS.SECRET_KEY_SESSION]).toBeUndefined();
  });

  it("reports failed, not success, when the passage has nothing to pass", async () => {
    driver(async () => ({ status: "nothing_to_pass" }));
    expect(await runPassage()).toEqual({ ok: false, error: "nothing_to_pass" });
  });

  it("reports failed when a step throws, with no detail for the popup", async () => {
    driver(async () => {
      throw new Error("passage /api/vault-cid failed (500)");
    });
    expect(await runPassage()).toEqual({ ok: false, error: "failed" });
  });

  it("does nothing on a device that already holds the key", async () => {
    await cacheSecretKeyInSession(COMMITTED);
    expect(await runPassage()).toEqual({ ok: true, status: "already_keyed" });
    expect(vi.mocked(runPassageWith)).not.toHaveBeenCalled();
  });
});
