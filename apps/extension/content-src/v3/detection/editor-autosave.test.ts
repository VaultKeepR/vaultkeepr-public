



import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  installEditorAutosave,
  setEditorCaptureSink,
  looksLikeCredential,
  __resetEditorAutosave,
  type EditorCapture } from
"./editor-autosave";

describe("editor-autosave", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
    __resetEditorAutosave();
  });
  afterEach(() => {
    __resetEditorAutosave();
  });

  it("is a no-op on non-editor pages", () => {
    const sink = vi.fn();
    setEditorCaptureSink(sink);
    installEditorAutosave();

    const input = document.createElement("input");
    document.body.appendChild(input);
    input.focus();
    const ev = new KeyboardEvent("keydown", { key: "Enter", ctrlKey: true, bubbles: true });
    input.dispatchEvent(ev);
    expect(sink).not.toHaveBeenCalled();
  });

  it("captures on Ctrl+Enter inside a contenteditable", () => {
    Object.defineProperty(document, "designMode", {
      configurable: true,
      get: () => "on"
    });
    const sink = vi.fn();
    setEditorCaptureSink(sink);
    installEditorAutosave();
    const ed = document.createElement("div");
    ed.setAttribute("contenteditable", "true");
    ed.id = "editor";
    ed.textContent = "Hello world";
    document.body.appendChild(ed);
    ed.focus();
    const ev = new KeyboardEvent("keydown", { key: "Enter", ctrlKey: true, bubbles: true });
    ed.dispatchEvent(ev);
    expect(sink).toHaveBeenCalledTimes(1);
    const capture = sink.mock.calls[0][0] as EditorCapture;
    expect(capture.text).toContain("Hello world");
    expect(capture.trigger).toBe("ctrl-enter");
  });

  it("captures on plain Enter on a button inside a ProseMirror editor", () => {
    const sink = vi.fn();
    setEditorCaptureSink(sink);
    installEditorAutosave();
    const pm = document.createElement("div");
    pm.className = "ProseMirror";
    document.body.appendChild(pm);
    const btn = document.createElement("button");
    btn.textContent = "Send";
    pm.appendChild(btn);
    btn.focus();
    const ev = new KeyboardEvent("keydown", { key: "Enter", bubbles: true });
    btn.dispatchEvent(ev);
    expect(sink).toHaveBeenCalledTimes(1);
  });

  it("does NOT call the sink if isEditorFrame is false", () => {

    const sink = vi.fn();
    setEditorCaptureSink(sink);
    installEditorAutosave();
    const input = document.createElement("input");
    input.type = "text";
    document.body.appendChild(input);
    input.focus();
    const ev = new KeyboardEvent("keydown", { key: "Enter", ctrlKey: true, bubbles: true });
    input.dispatchEvent(ev);
    expect(sink).not.toHaveBeenCalled();
  });

  it("truncates very long text to 4096 chars", () => {
    Object.defineProperty(document, "designMode", {
      configurable: true,
      get: () => "on"
    });
    const sink = vi.fn();
    setEditorCaptureSink(sink);
    installEditorAutosave();
    const ed = document.createElement("div");
    ed.setAttribute("contenteditable", "true");
    ed.textContent = "a".repeat(10000);
    document.body.appendChild(ed);
    ed.focus();
    const ev = new KeyboardEvent("keydown", { key: "Enter", ctrlKey: true, bubbles: true });
    ed.dispatchEvent(ev);
    const capture = sink.mock.calls[0][0] as EditorCapture;
    expect(capture.text.length).toBeLessThanOrEqual(4096);
  });

  it("does not call the sink if the editor text is empty", () => {
    Object.defineProperty(document, "designMode", {
      configurable: true,
      get: () => "on"
    });
    const sink = vi.fn();
    setEditorCaptureSink(sink);
    installEditorAutosave();
    const ed = document.createElement("div");
    ed.setAttribute("contenteditable", "true");
    ed.textContent = "";
    document.body.appendChild(ed);
    ed.focus();
    const ev = new KeyboardEvent("keydown", { key: "Enter", ctrlKey: true, bubbles: true });
    ed.dispatchEvent(ev);
    expect(sink).not.toHaveBeenCalled();
  });
});

describe("looksLikeCredential", () => {
  it("returns false for normal email text", () => {
    expect(looksLikeCredential("Hello, just checking in. Bob.")).toBe(false);
  });

  it("returns true for email + password", () => {
    expect(
      looksLikeCredential("user bob@example.com password Hunter2hunter")
    ).toBe(true);
  });

  it("returns true for Stripe live key", () => {
    // Assembled at run time: the fixture stays fake without ever looking like
    // a live key to a secret scanner.
    const stripeLive = ["sk", "live", "EXAMPLE_FAKE_KEY_00"].join("_");
    expect(looksLikeCredential(stripeLive)).toBe(true);
  });

  it("returns true for AWS access key", () => {
    expect(looksLikeCredential("AKIAIOSFODNN7EXAMPLE")).toBe(true);
  });

  it("returns false for short text", () => {
    expect(looksLikeCredential("hi")).toBe(false);
  });
});