




























import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { setupDOM } from "../tests/helpers/dom-mock";

type ModuleShape = typeof import("./autosave-observer");

describe("manual credential tracking — helper API", () => {
  beforeEach(async () => {
    setupDOM();
    vi.resetModules();
    document.body.innerHTML = "";
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("getUserTypedCredentials returns null when no snapshot is set", async () => {
    const mod = (await import("./autosave-observer")) as ModuleShape;
    expect(mod.getUserTypedCredentials()).toBeNull();
  });

  it("setUserTypedCredentials stores the snapshot for later retrieval", async () => {
    const mod = (await import("./autosave-observer")) as ModuleShape;
    mod.setUserTypedCredentials({
      url: "https://example.com/login",
      username: "alice",
      password: "secret"
    });
    const typed = mod.getUserTypedCredentials();
    expect(typed).not.toBeNull();
    expect(typed?.username).toBe("alice");
    expect(typed?.password).toBe("secret");
    expect(typed?.url).toBe("https://example.com/login");
  });

  it("setUserTypedCredentials ignores empty passwords (defensive)", async () => {
    const mod = (await import("./autosave-observer")) as ModuleShape;
    mod.setUserTypedCredentials({
      url: "https://example.com",
      username: "alice",
      password: ""
    });
    expect(mod.getUserTypedCredentials()).toBeNull();
  });

  it("clearUserTypedCredentials removes the snapshot", async () => {
    const mod = (await import("./autosave-observer")) as ModuleShape;
    mod.setUserTypedCredentials({
      url: "https://example.com",
      username: "alice",
      password: "secret"
    });
    mod.clearUserTypedCredentials();
    expect(mod.getUserTypedCredentials()).toBeNull();
  });

  it("expired snapshots are treated as null (TTL guard)", async () => {
    vi.useFakeTimers();
    try {
      const mod = (await import("./autosave-observer")) as ModuleShape;
      mod.setUserTypedCredentials({
        url: "https://example.com",
        username: "alice",
        password: "secret"
      });

      vi.advanceTimersByTime(31_000);
      expect(mod.getUserTypedCredentials()).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("setupManualCredentialTracking — listener registration", () => {
  beforeEach(async () => {
    setupDOM();
    vi.resetModules();
    document.body.innerHTML = "";
    document.documentElement.removeAttribute("data-vk-manual-cred");
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("registers a capture-phase document-level input + click listener", async () => {
    const mod = (await import("./autosave-observer")) as ModuleShape;
    const addSpy = vi.spyOn(document, "addEventListener");
    mod.setupManualCredentialTracking();


    const inputCall = addSpy.mock.calls.find(([type]) => type === "input");
    const clickCall = addSpy.mock.calls.find(([type]) => type === "click");
    expect(inputCall).toBeDefined();
    expect(clickCall).toBeDefined();

    expect(inputCall?.[2]).toBe(true);
    expect(clickCall?.[2]).toBe(true);
  });

  it("is idempotent — calling twice does not register duplicate listeners", async () => {
    const mod = (await import("./autosave-observer")) as ModuleShape;
    const addSpy = vi.spyOn(document, "addEventListener");
    mod.setupManualCredentialTracking();
    mod.setupManualCredentialTracking();
    mod.setupManualCredentialTracking();
    const inputCalls = addSpy.mock.calls.filter(([type]) => type === "input");
    const clickCalls = addSpy.mock.calls.filter(([type]) => type === "click");


    expect(inputCalls.length).toBeLessThanOrEqual(1);
    expect(clickCalls.length).toBeLessThanOrEqual(1);
  });

  it("ignores programmatic input (e.isTrusted === false)", async () => {
    const mod = (await import("./autosave-observer")) as ModuleShape;
    mod.setupManualCredentialTracking();

    const form = document.createElement("form");
    document.body.appendChild(form);
    const pw = document.createElement("input");
    pw.type = "password";
    form.appendChild(pw);
    Object.defineProperty(pw, "offsetWidth", { configurable: true, value: 100 });
    Object.defineProperty(pw, "offsetHeight", { configurable: true, value: 20 });


    pw.value = "auto-filled";
    pw.dispatchEvent(new Event("input", { bubbles: true }));
    expect(mod.getUserTypedCredentials()).toBeNull();
  });
});

describe("maybeOfferManualSave", () => {
  beforeEach(async () => {
    setupDOM();
    vi.resetModules();
    document.body.innerHTML = "";




    (globalThis as unknown as {chrome: unknown;}).chrome = {
      runtime: {
        sendMessage: vi.fn(
          (
          msg: {type?: string;},
          cb: (res: unknown) => void) =>
          {
            if (msg?.type === "GET_VAULT_ENTRIES") {
              cb({ entries: [], locked: false });
            } else {
              cb({ ok: true });
            }
          }
        ),
        lastError: undefined
      }
    };
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("is a no-op when no user-typed snapshot exists", async () => {
    const mod = (await import("./autosave-observer")) as ModuleShape;
    mod.maybeOfferManualSave();
    const { overlayManager } = await import(
      "./overlays-v2/core/OverlayManager"
    );
    expect(overlayManager.isOpen("savePrompt")).toBe(false);
  });

  it("clears the snapshot before opening the prompt (so double-fires are no-ops)", async () => {

    const mod = (await import("./autosave-observer")) as ModuleShape;
    mod.setUserTypedCredentials({
      url: "https://example.com/login",
      username: "alice",
      password: "secret"
    });
    mod.maybeOfferManualSave();


    expect(mod.getUserTypedCredentials()).toBeNull();
    mod.maybeOfferManualSave();
    const { overlayManager } = await import(
      "./overlays-v2/core/OverlayManager"
    );


    expect(overlayManager.isOpen("savePrompt")).toBe(true);

    const spec = overlayManager.get<{kind: "add" | "update";}>("savePrompt");
    expect(spec?.props.kind).toBe("add");
  });

  it("sets _pendingSaveData when at least one entry matches", async () => {

    (globalThis as unknown as {chrome: unknown;}).chrome = {
      runtime: {
        sendMessage: vi.fn(
          (
          msg: {type?: string;},
          cb: (res: unknown) => void) =>
          {
            if (msg?.type === "GET_VAULT_ENTRIES") {
              cb({
                entries: [
                {
                  id: "1",
                  url: "https://example.com/login",
                  username: "alice",
                  password: "different"
                }],

                locked: false
              });
            } else {
              cb({ ok: true });
            }
          }
        ),
        lastError: undefined
      }
    };

    const mod = (await import("./autosave-observer")) as ModuleShape;
    mod.setUserTypedCredentials({
      url: "https://example.com/login",
      username: "alice",
      password: "secret"
    });
    mod.maybeOfferManualSave();


    const pending = mod.getPendingSaveData();
    expect(pending).not.toBeNull();
    expect(pending?.username).toBe("alice");
    expect(pending?.password).toBe("secret");
    expect(pending?.url).toBe("https://example.com/login");

    const { overlayManager } = await import(
      "./overlays-v2/core/OverlayManager"
    );
    expect(overlayManager.isOpen("savePrompt")).toBe(true);
  });

  it("opens savePrompt with the correct { kind, data } prop shape (regression: no crash on submit)", async () => {
    const mod = (await import("./autosave-observer")) as ModuleShape;
    mod.setUserTypedCredentials({
      url: "https://example.com/login",
      username: "alice",
      password: "secret"
    });
    mod.maybeOfferManualSave();

    const { overlayManager } = await import(
      "./overlays-v2/core/OverlayManager"
    );
    expect(overlayManager.isOpen("savePrompt")).toBe(true);
    const spec = overlayManager.get<{
      kind: "add" | "update";
      data: {url: string;username: string;password: string;};
    }>("savePrompt");



    expect(spec?.props.data).toEqual({
      url: "https://example.com/login",
      username: "alice",
      password: "secret"
    });
    expect(spec?.props.kind).toBe("add");
  });

  it("does NOT open the prompt when credentials are already known (no duplicate save)", async () => {
    (globalThis as unknown as {chrome: unknown;}).chrome = {
      runtime: {
        sendMessage: vi.fn(
          (
          msg: {type?: string;},
          cb: (res: unknown) => void) =>
          {
            if (msg?.type === "GET_VAULT_ENTRIES") {
              cb({
                entries: [
                {
                  id: "1",
                  url: "https://example.com/login",
                  username: "alice",
                  password: "secret"
                }],

                locked: false
              });
            } else {
              cb({ ok: true });
            }
          }
        ),
        lastError: undefined
      }
    };

    const mod = (await import("./autosave-observer")) as ModuleShape;
    mod.setUserTypedCredentials({
      url: "https://example.com/login",
      username: "alice",
      password: "secret"
    });
    mod.maybeOfferManualSave();


    const { overlayManager } = await import(
      "./overlays-v2/core/OverlayManager"
    );
    expect(overlayManager.isOpen("savePrompt")).toBe(false);

    expect(mod.getUserTypedCredentials()).toBeNull();
  });

  it("skips when the vault is locked (can't fetch entries anyway)", async () => {
    (globalThis as unknown as {chrome: unknown;}).chrome = {
      runtime: {
        sendMessage: vi.fn(
          (
          msg: {type?: string;},
          cb: (res: unknown) => void) =>
          {
            if (msg?.type === "GET_VAULT_ENTRIES") {
              cb({ entries: [], locked: true });
            } else {
              cb({ ok: true });
            }
          }
        ),
        lastError: undefined
      }
    };

    const mod = (await import("./autosave-observer")) as ModuleShape;
    mod.setUserTypedCredentials({
      url: "https://example.com/login",
      username: "alice",
      password: "secret"
    });
    mod.maybeOfferManualSave();
    const { overlayManager } = await import(
      "./overlays-v2/core/OverlayManager"
    );
    expect(overlayManager.isOpen("savePrompt")).toBe(false);
  });
});

describe("prefetchEntries (entries-cache)", () => {
  beforeEach(() => {
    setupDOM();
    vi.resetModules();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("sends GET_VAULT_ENTRIES on first call when the cache is empty", async () => {
    const sendMessage = vi.fn(
      (_msg: unknown, cb: (res: unknown) => void) => {
        cb({ entries: [{ id: "1", url: "https://x.com" }], locked: false });
      }
    );
    (globalThis as unknown as {chrome: unknown;}).chrome = {
      runtime: { id: "test", sendMessage, lastError: null }
    };

    const { prefetchEntries, getCachedEntries } = await import(
      "./entries-cache"
    );
    prefetchEntries();
    expect(sendMessage).toHaveBeenCalledWith(
      { type: "GET_VAULT_ENTRIES" },
      expect.any(Function)
    );

    getCachedEntries((entries) => {
      expect(entries.length).toBe(1);
    });
  });

  it("is idempotent — does not send a second request while one is in flight", async () => {
    let resolveCb: (res: unknown) => void = () => {};
    const sendMessage = vi.fn(
      (_msg: unknown, cb: (res: unknown) => void) => {
        resolveCb = cb;
      }
    );
    (globalThis as unknown as {chrome: unknown;}).chrome = {
      runtime: { id: "test", sendMessage, lastError: null }
    };

    const { prefetchEntries } = await import("./entries-cache");
    prefetchEntries();
    prefetchEntries();
    prefetchEntries();

    expect(sendMessage).toHaveBeenCalledTimes(1);


    resolveCb({ entries: [], locked: false });
  });

  it("getCachedEntries piggybacks an in-flight fetch instead of racing it", async () => {
    let resolveCb: (res: unknown) => void = () => {};
    const sendMessage = vi.fn(
      (_msg: unknown, cb: (res: unknown) => void) => {
        resolveCb = cb;
      }
    );
    (globalThis as unknown as {chrome: unknown;}).chrome = {
      runtime: { id: "test", sendMessage, lastError: null }
    };

    const { getCachedEntries } = await import("./entries-cache");
    const seen: unknown[][] = [];
    getCachedEntries((entries) => seen.push([entries, "first"]));
    getCachedEntries((entries) => seen.push([entries, "second"]));

    expect(sendMessage).toHaveBeenCalledTimes(1);
    expect(seen).toEqual([]);

    resolveCb({ entries: [{ id: "1", username: "a@example.invalid" }], locked: false });

    expect(seen).toEqual([
      [[{ id: "1", username: "a@example.invalid" }], "first"],
      [[{ id: "1", username: "a@example.invalid" }], "second"],
    ]);
  });

  it("does nothing when the cache is already warm (within TTL)", async () => {
    const sendMessage = vi.fn(
      (_msg: unknown, cb: (res: unknown) => void) => {
        cb({ entries: [], locked: false });
      }
    );
    (globalThis as unknown as {chrome: unknown;}).chrome = {
      runtime: { id: "test", sendMessage, lastError: null }
    };

    const { prefetchEntries, prewarmEntriesCache } = await import(
      "./entries-cache"
    );
    prewarmEntriesCache([{ id: "1" }], false);
    prefetchEntries();

    expect(sendMessage).not.toHaveBeenCalled();
  });
});
describe("manual save snapshot after the 30 s TTL", () => {
  beforeEach(async () => {
    setupDOM();
    vi.resetModules();
    document.body.innerHTML = "";
    (globalThis as unknown as {chrome: unknown;}).chrome = {
      runtime: {
        sendMessage: vi.fn(
          (
          msg: {type?: string;},
          cb: (res: unknown) => void) =>
          {
            if (msg?.type === "GET_VAULT_ENTRIES") {
              cb({ entries: [], locked: false });
            } else {
              cb({ ok: true });
            }
          }
        ),
        lastError: undefined
      }
    };
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("re-reads a live password field and renews an expired snapshot", async () => {
    vi.useFakeTimers();
    const mod = (await import("./autosave-observer")) as ModuleShape;
    document.body.innerHTML = '<form><input id="u" type="email" autocomplete="username"><input id="p" type="password" autocomplete="current-password"></form>';
    const user = document.getElementById("u") as HTMLInputElement;
    const pass = document.getElementById("p") as HTMLInputElement;
    user.value = "alice@example.invalid";
    pass.value = "SYNTHETIC-ONLY-42!";

    mod.captureManualCredentialsFromDom();
    expect(mod.getUserTypedCredentials()?.capturedAt).toBe(Date.now());

    vi.advanceTimersByTime(31_000);
    expect(mod.getUserTypedCredentials()).toBeNull();

    mod.captureManualCredentialsFromDom();
    const fresh = mod.getUserTypedCredentials();
    expect(fresh).not.toBeNull();
    expect(fresh?.username).toBe("alice@example.invalid");
    expect(fresh?.password).toBe("SYNTHETIC-ONLY-42!");
    expect(fresh?.capturedAt).toBe(Date.now());
  });

  it("renews the snapshot on a late page fetch login signal and opens the save prompt", async () => {
    vi.useFakeTimers();
    const mod = (await import("./autosave-observer")) as ModuleShape;
    document.body.innerHTML = '<form><input id="u" type="email" autocomplete="username"><input id="p" type="password" autocomplete="current-password"></form>';
    (document.getElementById("u") as HTMLInputElement).value = "late@example.invalid";
    (document.getElementById("p") as HTMLInputElement).value = "SYNTHETIC-LATE-42!";

    mod.captureManualCredentialsFromDom();
    vi.advanceTimersByTime(31_000);
    expect(mod.getUserTypedCredentials()).toBeNull();

    window.dispatchEvent(new window.MessageEvent("message", {
      data: { channel: "vk-webauthn", direction: "page-to-content", type: "AUTH_LIKE_LOGIN" },
      origin: window.location.origin,
      source: window
    }));

    const { overlayManager } = await import("./overlays-v2/core/OverlayManager");
    expect(overlayManager.isOpen("savePrompt")).toBe(true);
    const spec = overlayManager.get<{ kind: "add" | "update"; data: { username: string; password: string } }>("savePrompt");
    expect(spec?.props.data.username).toBe("late@example.invalid");
    expect(spec?.props.data.password).toBe("SYNTHETIC-LATE-42!");
  });

  it("registers the page-to-content fetch listener only once", async () => {
    const mod = (await import("./autosave-observer")) as ModuleShape;
    const addSpy = vi.spyOn(window, "addEventListener");
    mod.setUserTypedCredentials({ url: "https://example.com/login", username: "a", password: "b" });
    mod.setUserTypedCredentials({ url: "https://example.com/login", username: "a", password: "c" });
    const messageListeners = addSpy.mock.calls.filter(([type]) => type === "message");
    expect(messageListeners).toHaveLength(1);
  });
});
