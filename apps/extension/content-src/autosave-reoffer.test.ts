












import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { setupDOM } from "../tests/helpers/dom-mock";

type ModuleShape = typeof import("./autosave-observer");

describe("reofferPendingSave (ProtonPass-like destination-page re-offer)", () => {
  beforeEach(async () => {
    setupDOM();
    vi.resetModules();
    document.body.innerHTML = "";
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  function mockChrome(routes: {
    GET_PENDING_SAVE?: unknown;
    GET_VAULT_ENTRIES?: unknown;
  }) {
    (globalThis as unknown as {chrome: unknown;}).chrome = {
      runtime: {
        sendMessage: vi.fn(
          (msg: {type?: string;}, cb: (res: unknown) => void) => {
            if (msg?.type === "GET_PENDING_SAVE") {
              cb(routes.GET_PENDING_SAVE ?? { pendingSave: null });
            } else if (msg?.type === "GET_VAULT_ENTRIES") {
              cb(routes.GET_VAULT_ENTRIES ?? { entries: [], locked: false });
            } else {
              cb({ ok: true });
            }
          }
        ),
        lastError: undefined
      }
    };
  }

  it("opens the save prompt (add) when a pending save was persisted", async () => {
    mockChrome({
      GET_PENDING_SAVE: {
        pendingSave: {
          url: "https://example.com/login",
          username: "alice",
          password: "secret"
        }
      },
      GET_VAULT_ENTRIES: { entries: [], locked: false }
    });
    const mod = (await import("./autosave-observer")) as ModuleShape;
    const { overlayManager } = await import(
      "./overlays-v2/core/OverlayManager"
    );
    expect(overlayManager.isOpen("savePrompt")).toBe(false);
    mod.reofferPendingSave();



    await Promise.resolve();
    await Promise.resolve();
    expect(overlayManager.isOpen("savePrompt")).toBe(true);
    const spec = overlayManager.get<{kind: "add" | "update";}>("savePrompt");
    expect(spec?.props.kind).toBe("add");
  });

  it("opens the save prompt (update) when the same user has a different password", async () => {
    mockChrome({
      GET_PENDING_SAVE: {
        pendingSave: {
          url: "https://example.com/login",
          username: "alice",
          password: "new-secret"
        }
      },
      GET_VAULT_ENTRIES: {
        entries: [
        {
          id: "1",
          url: "https://example.com/login",
          username: "alice",
          password: "old-secret"
        }],

        locked: false
      }
    });
    const mod = (await import("./autosave-observer")) as ModuleShape;
    const { overlayManager } = await import(
      "./overlays-v2/core/OverlayManager"
    );
    mod.reofferPendingSave();
    await Promise.resolve();
    await Promise.resolve();
    expect(overlayManager.isOpen("savePrompt")).toBe(true);
    const spec = overlayManager.get<{kind: "add" | "update";}>("savePrompt");
    expect(spec?.props.kind).toBe("update");
  });

  it("is a no-op when no pending save was persisted", async () => {
    mockChrome({ GET_PENDING_SAVE: { pendingSave: null } });
    const mod = (await import("./autosave-observer")) as ModuleShape;
    const { overlayManager } = await import(
      "./overlays-v2/core/OverlayManager"
    );
    mod.reofferPendingSave();
    await Promise.resolve();
    await Promise.resolve();
    expect(overlayManager.isOpen("savePrompt")).toBe(false);
  });

  it("does not open the prompt when the credentials are already known (no nag)", async () => {
    mockChrome({
      GET_PENDING_SAVE: {
        pendingSave: {
          url: "https://example.com/login",
          username: "alice",
          password: "secret"
        }
      },
      GET_VAULT_ENTRIES: {
        entries: [
        {
          id: "1",
          url: "https://example.com/login",
          username: "alice",
          password: "secret"
        }],

        locked: false
      }
    });
    const mod = (await import("./autosave-observer")) as ModuleShape;
    const { overlayManager } = await import(
      "./overlays-v2/core/OverlayManager"
    );
    mod.reofferPendingSave();
    await Promise.resolve();
    await Promise.resolve();
    expect(overlayManager.isOpen("savePrompt")).toBe(false);
  });

  it("is a no-op when the vault is locked", async () => {
    mockChrome({
      GET_PENDING_SAVE: {
        pendingSave: {
          url: "https://example.com/login",
          username: "alice",
          password: "secret"
        }
      },
      GET_VAULT_ENTRIES: { entries: [], locked: true }
    });
    const mod = (await import("./autosave-observer")) as ModuleShape;
    const { overlayManager } = await import(
      "./overlays-v2/core/OverlayManager"
    );
    mod.reofferPendingSave();
    await Promise.resolve();
    await Promise.resolve();
    expect(overlayManager.isOpen("savePrompt")).toBe(false);
  });

  it("consumes the pending save (one-shot — a second call is a no-op)", async () => {
    const sendSpy = vi.fn(
      (msg: {type?: string;}, cb: (res: unknown) => void) => {
        if (msg?.type === "GET_PENDING_SAVE") {



          if (sendSpy.mock.calls.filter((c) => c[0]?.type === "GET_PENDING_SAVE").length === 1) {
            cb({
              pendingSave: {
                url: "https://example.com/login",
                username: "alice",
                password: "secret"
              }
            });
          } else {
            cb({ pendingSave: null });
          }
        } else if (msg?.type === "GET_VAULT_ENTRIES") {
          cb({ entries: [], locked: false });
        } else {
          cb({ ok: true });
        }
      }
    );
    (globalThis as unknown as {chrome: unknown;}).chrome = {
      runtime: { sendMessage: sendSpy, lastError: undefined }
    };
    const mod = (await import("./autosave-observer")) as ModuleShape;
    const { overlayManager } = await import(
      "./overlays-v2/core/OverlayManager"
    );
    mod.reofferPendingSave();
    await Promise.resolve();
    await Promise.resolve();
    expect(overlayManager.isOpen("savePrompt")).toBe(true);


    overlayManager.close("savePrompt");
    mod.reofferPendingSave();
    await Promise.resolve();
    await Promise.resolve();
    expect(overlayManager.isOpen("savePrompt")).toBe(false);
  });
});