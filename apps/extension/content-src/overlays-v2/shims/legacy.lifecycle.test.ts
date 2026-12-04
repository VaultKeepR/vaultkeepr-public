import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { overlayManager } from "../core/OverlayManager";
import { showOverlay, showCardOverlay, showIdentityOverlay, showChangePasswordOverlay, showSavePrompt } from "./legacy";
import { invalidateEntriesCache } from "../../entries-cache";
import { setActiveAnchor } from "../core/useAnchor";
import { installChromeMock } from "../../../tests/helpers/chrome-mock";

type EntryResponse = { entries: Array<{ id: string; url: string; username: string }>; locked: boolean };
const callbacks: Array<(response: EntryResponse) => void> = [];

function field(parent: HTMLElement | ShadowRoot = document.body, name = "password") {
  const input = document.createElement("input");
  input.type = "password";
  input.name = name;
  parent.appendChild(input);
  return input;
}

function response(): EntryResponse {
  return { entries: [{ id: "synthetic-login", url: window.location.href, username: "fixture-user" }], locked: false };
}

async function request(anchor: HTMLElement, frame: number | null = null, bypass = false) {
  const expected = callbacks.length + 1;
  expect(showOverlay(undefined, window.location.href, frame, anchor, bypass, null, 90)).toBe("open");
  await vi.waitFor(() => expect(callbacks).toHaveLength(expected));
  return callbacks[expected - 1];
}

beforeEach(() => {
  overlayManager.closeAll();
  invalidateEntriesCache();
  setActiveAnchor(null);
  document.body.replaceChildren();
  window.history.replaceState({}, "", "/login");
  callbacks.length = 0;
  const chrome = installChromeMock();
  chrome.runtime.sendMessage.mockImplementation((message: { type: string }, callback?: (response: unknown) => void) => {
    if (message.type === "GET_VAULT_ENTRIES" && callback) callbacks.push(callback);
    else callback?.({});
  });
});

afterEach(() => {
  overlayManager.closeAll();
  invalidateEntriesCache();
  setActiveAnchor(null);
  vi.restoreAllMocks();
});

// A page-world call may bypass a content-world history wrapper.
const pagePushState = window.history.pushState.bind(window.history);

describe("legacy async overlay ownership", () => {
  it.each(["card", "identity", "changePassword"] as const)(
    "%s cache updates cannot reopen a closed placeholder after suppression expires",
    async (kind) => {
      const anchor = field();
      if (kind === "card") showCardOverlay(undefined, null, anchor);
      else if (kind === "identity") showIdentityOverlay(undefined, anchor);
      else showChangePasswordOverlay(anchor);
      expect(overlayManager.isOpen(kind)).toBe(true);
      await vi.waitFor(() => expect(callbacks).toHaveLength(1));
      overlayManager.close(kind);
      vi.spyOn(Date, "now").mockReturnValue(Date.now() + 31_000);
      callbacks[0](response());
      expect(overlayManager.isOpen(kind)).toBe(false);
    }
  );

  it("save prompt data resolution cannot reopen a dismissed prompt", async () => {
    showSavePrompt();
    expect(overlayManager.isOpen("savePrompt")).toBe(true);
    overlayManager.close("savePrompt");
    vi.spyOn(Date, "now").mockReturnValue(Date.now() + 31_000);
    await vi.dynamicImportSettled();
    expect(overlayManager.isOpen("savePrompt")).toBe(false);
  });

  it("an actual URL change cancels a pending response even when history wrappers are bypassed", async () => {
    const resolve = await request(field());
    const entries = response();
    pagePushState({}, "", "/next");
    resolve(entries);
    expect(overlayManager.isOpen("login")).toBe(false);
  });

  it("opens a current request with its exact field and source frame", async () => {
    const anchor = field();
    const resolve = await request(anchor, 22);
    resolve(response());
    const spec = overlayManager.get<{ anchor: HTMLElement; sourceFrameId: number }>("login");
    expect(spec?.props.anchor).toBe(anchor);
    expect(spec?.props.sourceFrameId).toBe(22);
  });

  it("focus moving to another site field invalidates the pending response", async () => {
    const anchor = field();
    const other = field(document.body, "other-form");
    anchor.focus();
    const resolve = await request(anchor);
    other.focus();
    resolve(response());
    expect(overlayManager.isOpen("login")).toBe(false);
  });

  it("focus in VaultKeepR's own shadow UI does not transfer the site owner", async () => {
    const anchor = field();
    anchor.focus();
    const resolve = await request(anchor);
    const host = document.createElement("div");
    host.setAttribute("data-vk-isolated-host", "1");
    document.body.append(host);
    const search = document.createElement("input");
    host.attachShadow({ mode: "open" }).append(search);
    search.focus();
    resolve(response());
    expect(overlayManager.get<{ anchor: HTMLElement }>("login")?.props.anchor).toBe(anchor);
  });

  it("captures the fallback anchor before imports and cache callbacks", async () => {
    const anchor = field();
    setActiveAnchor(anchor);
    expect(showOverlay(undefined, window.location.href, null, undefined, false, null, 90)).toBe("open");
    await vi.waitFor(() => expect(callbacks).toHaveLength(1));
    setActiveAnchor(null);
    callbacks[0](response());
    expect(overlayManager.get<{ anchor: HTMLElement }>("login")?.props.anchor).toBe(anchor);
  });

  it("one shared vault response preserves the newest field and frame", async () => {
    const a = field(document.body, "a");
    const b = field(document.body, "b");
    const resolve = await request(a, 11);
    // A second open while the first fetch is still in flight piggybacks that
    // response instead of racing a second GET_VAULT_ENTRIES; each owner
    // still applies its own anchor and request-token gates.
    expect(showOverlay(undefined, window.location.href, 22, b, false, null, 90)).toBe("open");
    expect(callbacks).toHaveLength(1);
    await vi.waitFor(() => {
      resolve(response());
      expect(overlayManager.get<{ anchor: HTMLElement }>("login")?.props.anchor).toBe(b);
    });
    const spec = overlayManager.get<{ anchor: HTMLElement; sourceFrameId: number }>("login");
    expect(spec?.props.anchor).toBe(b);
    expect(spec?.props.sourceFrameId).toBe(22);
  });

  it("closeAll cancels a pending request even with no active overlays", async () => {
    const resolve = await request(field());
    overlayManager.closeAll();
    resolve(response());
    expect(overlayManager.isOpen("login")).toBe(false);
  });

  it("a detached field cannot open from a pending response", async () => {
    const anchor = field();
    const resolve = await request(anchor);
    anchor.remove();
    resolve(response());
    expect(overlayManager.isOpen("login")).toBe(false);
  });

  it("a connected shadow field remains a valid owner", async () => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const anchor = field(host.attachShadow({ mode: "open" }));
    expect(anchor.isConnected).toBe(true);
    expect(document.contains(anchor)).toBe(false);
    const resolve = await request(anchor);
    resolve(response());
    expect(overlayManager.get<{ anchor: HTMLElement }>("login")?.props.anchor).toBe(anchor);
  });

  it("close before the first opening cancels the pending request beyond the cooldown", async () => {
    const anchor = field();
    const resolve = await request(anchor, null, true);
    expect(overlayManager.isOpen("login")).toBe(false);
    overlayManager.close("login");
    vi.spyOn(Date, "now").mockReturnValue(Date.now() + 31_000);
    resolve(response());
    expect(overlayManager.isOpen("login")).toBe(false);
  });
});
