


import { describe, it, expect, beforeEach } from "vitest";
import { setupDOM } from "../../tests/helpers/dom-mock";

beforeEach(() => {
  setupDOM(
    `<html><body></body></html>`,
    "https://example.com"
  );
});

describe("isRichEditor", () => {
  it("detects plain contenteditable div", async () => {
    const { isRichEditor } = await import(
      "../../content-src/autofill/rich-editor"
    );
    const div = document.createElement("div");
    div.setAttribute("contenteditable", "true");
    document.body.appendChild(div);
    expect(isRichEditor(div)).toBe(true);
  });

  it("detects Quill editor", async () => {
    const { isRichEditor } = await import(
      "../../content-src/autofill/rich-editor"
    );
    const div = document.createElement("div");
    div.className = "ql-editor";
    document.body.appendChild(div);
    expect(isRichEditor(div)).toBe(true);
  });

  it("detects TinyMCE editor", async () => {
    const { isRichEditor } = await import(
      "../../content-src/autofill/rich-editor"
    );
    const div = document.createElement("div");
    div.className = "mce-content-body";
    document.body.appendChild(div);
    expect(isRichEditor(div)).toBe(true);
  });

  it("detects CKEditor 5", async () => {
    const { isRichEditor } = await import(
      "../../content-src/autofill/rich-editor"
    );
    const div = document.createElement("div");
    div.className = "ck-content";
    document.body.appendChild(div);
    expect(isRichEditor(div)).toBe(true);
  });

  it("detects Slate editor", async () => {
    const { isRichEditor } = await import(
      "../../content-src/autofill/rich-editor"
    );
    const div = document.createElement("div");
    div.setAttribute("data-slate-editor", "");
    document.body.appendChild(div);
    expect(isRichEditor(div)).toBe(true);
  });

  it("detects ProseMirror editor", async () => {
    const { isRichEditor } = await import(
      "../../content-src/autofill/rich-editor"
    );
    const div = document.createElement("div");
    div.className = "ProseMirror";
    document.body.appendChild(div);
    expect(isRichEditor(div)).toBe(true);
  });

  it("returns false for plain div", async () => {
    const { isRichEditor } = await import(
      "../../content-src/autofill/rich-editor"
    );
    const div = document.createElement("div");
    document.body.appendChild(div);
    expect(isRichEditor(div)).toBe(false);
  });

  it("returns false for input element", async () => {
    const { isRichEditor } = await import(
      "../../content-src/autofill/rich-editor"
    );
    const input = document.createElement("input");
    document.body.appendChild(input);
    expect(isRichEditor(input)).toBe(false);
  });
});

describe("findRichEditorRoot", () => {
  it("finds contenteditable ancestor", async () => {
    const { findRichEditorRoot } = await import(
      "../../content-src/autofill/rich-editor"
    );
    const root = document.createElement("div");
    root.setAttribute("contenteditable", "true");
    const child = document.createElement("span");
    child.textContent = "hello";
    root.appendChild(child);
    document.body.appendChild(root);
    expect(findRichEditorRoot(child)).toBe(root);
  });

  it("returns null when not in editor", async () => {
    const { findRichEditorRoot } = await import(
      "../../content-src/autofill/rich-editor"
    );
    const div = document.createElement("div");
    const child = document.createElement("span");
    div.appendChild(child);
    document.body.appendChild(div);
    expect(findRichEditorRoot(child)).toBeNull();
  });
});

describe("fillContentEditable", () => {
  it("fills plain contenteditable with execCommand", async () => {
    const { fillContentEditable } = await import(
      "../../content-src/autofill/rich-editor"
    );
    const div = document.createElement("div");
    div.setAttribute("contenteditable", "true");
    document.body.appendChild(div);
    const result = fillContentEditable(div, "Hello World");
    expect(result.ok).toBe(true);
    expect(div.textContent?.trim()).toBe("Hello World");
  });

  it("dispatches input event with insertFromPaste type", async () => {
    const { fillContentEditable } = await import(
      "../../content-src/autofill/rich-editor"
    );
    const div = document.createElement("div");
    div.setAttribute("contenteditable", "true");
    document.body.appendChild(div);
    let inputType = "";
    div.addEventListener("input", (e) => {
      inputType = (e as InputEvent).inputType || "";
    });
    fillContentEditable(div, "Test");
    expect(inputType).toBe("insertFromPaste");
  });

  it("no-ops when value already matches", async () => {
    const { fillContentEditable } = await import(
      "../../content-src/autofill/rich-editor"
    );
    const div = document.createElement("div");
    div.setAttribute("contenteditable", "true");
    div.textContent = "same";
    document.body.appendChild(div);
    let inputFired = false;
    div.addEventListener("input", () => {inputFired = true;});
    const result = fillContentEditable(div, "same");
    expect(result.ok).toBe(true);
    expect(inputFired).toBe(false);
  });
});