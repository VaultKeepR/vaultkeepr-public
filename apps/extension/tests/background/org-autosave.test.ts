
import { describe, it, expect, beforeEach } from "vitest";
import {
  resolveAutosaveTarget,
  stagePendingOrgSave,
  readPendingOrgSave,
  clearPendingOrgSave,
  buildOrgEntriesFromPayloads,
  ORG_AUTOSAVE_PREFS_KEY,
  PENDING_ORG_SAVE_KEY
} from "../../background-src/org-autosave.js";

const store = new Map<string, unknown>();

type SessionArea = {
  get: (key: string | string[]) => Promise<Record<string, unknown>>;
  set: (items: Record<string, unknown>) => Promise<void>;
  remove: (key: string | string[]) => Promise<void>;
};

const sessionArea: SessionArea = {
  async get(key) {
    const keys = Array.isArray(key) ? key : [key];
    const out: Record<string, unknown> = {};
    for (const k of keys) if (store.has(k)) out[k] = store.get(k);
    return out;
  },
  async set(items) {
    for (const [k, v] of Object.entries(items)) store.set(k, v);
  },
  async remove(key) {
    const keys = Array.isArray(key) ? key : [key];
    for (const k of keys) store.delete(k);
  }
};

(globalThis as unknown as {chrome?: unknown}).chrome = { storage: { session: sessionArea } };

beforeEach(() => {
  store.clear();
});

describe("resolveAutosaveTarget — routage autosave org (Step 1.3 close)", () => {
  const prefsOrg = { enabled: true, vaultId: "vault-1" };

  it("route vers org si pref activée + vaultId + domaine whitelisté", () => {
    expect(resolveAutosaveTarget({ prefs: prefsOrg, isWhitelisted: true })).toEqual({
      target: "org",
      vaultId: "vault-1"
    });
  });

  it("reste personnel si pref désactivée", () => {
    expect(resolveAutosaveTarget({ prefs: { enabled: false, vaultId: "v" }, isWhitelisted: true }).target).toBe("personal");
  });

  it("reste personnel sans vaultId", () => {
    expect(resolveAutosaveTarget({ prefs: { enabled: true }, isWhitelisted: true }).target).toBe("personal");
  });

  it("reste personnel hors domaines whitelistés", () => {
    expect(resolveAutosaveTarget({ prefs: prefsOrg, isWhitelisted: false }).target).toBe("personal");
  });

  it("reste personnel si prefs absentes ou corrompues", () => {
    expect(resolveAutosaveTarget({ prefs: undefined, isWhitelisted: true }).target).toBe("personal");
    expect(resolveAutosaveTarget({ prefs: null as never, isWhitelisted: true }).target).toBe("personal");
    expect(resolveAutosaveTarget({ prefs: "x" as never, isWhitelisted: true }).target).toBe("personal");
  });
});

describe("file d'attente pendingOrgSave", () => {
  it("stage puis read renvoie la file ; payload invalidé -> null", async () => {
    const entries = buildOrgEntriesFromPayloads([{ url: "https://app.acme.com", username: "jdoe", password: "s3cret" }]);
    await stagePendingOrgSave({ payload: entries, vaultId: "vault-1", url: "https://app.acme.com", ts: Date.now() });
    expect(store.has(PENDING_ORG_SAVE_KEY)).toBe(true);
    const pending = await readPendingOrgSave() as { vaultId: string; payload: Array<{ username: string }> } | null;
    expect(pending?.vaultId).toBe("vault-1");
    expect(pending?.payload[0].username).toBe("jdoe");

    await sessionArea.set({ [PENDING_ORG_SAVE_KEY]: { foo: 1 } });
    expect(await readPendingOrgSave()).toBeNull();
  });

  it("buildOrgEntriesFromPayloads normalise et rejette les payloads vides", () => {
    const out = buildOrgEntriesFromPayloads([
      { url: 42 as never, username: "u", password: "p" },
      null,
      undefined
    ] as never);
    expect(out).toHaveLength(1);
    expect(out[0].url).toBe("");
    expect(typeof out[0].username).toBe("string");
    expect(out[0].id.startsWith("org-auto-")).toBe(true);
    expect(buildOrgEntriesFromPayloads(undefined)).toEqual([]);
  });

  it("clearPendingOrgSave vide le slot", async () => {
    await stagePendingOrgSave({ payload: [], vaultId: "v", url: "", ts: Date.now() });
    await clearPendingOrgSave();
    expect(store.has(PENDING_ORG_SAVE_KEY)).toBe(false);
  });
});

describe("clé de prefs partagées background/popup", () => {
  it("constante stable pour le contrat background <-> popup", () => {
    expect(ORG_AUTOSAVE_PREFS_KEY).toBe("vkOrgAutoSavePrefs");
  });
});
