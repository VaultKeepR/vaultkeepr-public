

































const CTRL_ENTER = "Control+Enter";
const META_ENTER = "Meta+Enter";

import { logger } from "@vaultkeepr/logger";
export interface EditorCapture {

  text: string;

  element: HTMLElement;

  isEditor: boolean;

  capturedAt: number;

  trigger: "ctrl-enter" | "enter" | "blur";
}






export type EditorCaptureSink = (capture: EditorCapture) => void;

let _sink: EditorCaptureSink = () => {};
let _installed = false;
let _abortController: AbortController | null = null;


export function setEditorCaptureSink(sink: EditorCaptureSink): void {
  _sink = sink;
}









export function installEditorAutosave(): () => void {
  if (_installed) return () => {};
  if (typeof document === "undefined") return () => {};
  if (typeof window === "undefined") return () => {};
  _installed = true;




  const ac = new AbortController();
  _abortController = ac;
  const handler = (e: KeyboardEvent) => {
    const target = e.target;
    if (!(target instanceof HTMLElement)) return;





    if (!isInEditor(target)) return;

    const isCtrlEnter =
    (e.ctrlKey || e.metaKey) && e.key === "Enter";
    const isEnterOnButton =
    e.key === "Enter" && target.tagName === "BUTTON";
    if (!isCtrlEnter && !isEnterOnButton) return;


    const text = readEditorText(target);
    if (!text) return;
    const capture: EditorCapture = {
      text,
      element: target,



      isEditor: true,
      capturedAt: Date.now(),
      trigger: isCtrlEnter ? "ctrl-enter" : "enter"
    };
    try {
      _sink(capture);
    } catch (err) {
      if (typeof console !== "undefined") {
        logger.error("[VaultKeepR] editor-autosave sink threw:", err);
      }
    }
  };


  document.addEventListener("keydown", handler, { signal: ac.signal });
  return () => {
    ac.abort();
    _installed = false;
    _abortController = null;
  };
}






export function __resetEditorAutosave(): void {
  if (_abortController) {
    _abortController.abort();
    _abortController = null;
  }
  _installed = false;
}











function isInEditor(el: HTMLElement): boolean {



  if (el.isContentEditable === true) return true;

  if (isContentEditableAttr(el)) return true;

  let cur: HTMLElement | null = el;
  while (cur) {
    if (cur.isContentEditable === true) return true;
    if (isContentEditableAttr(cur)) return true;
    cur = cur.parentElement;
  }

  cur = el;
  while (cur) {
    const cls = (cur.className || "").toString();
    if (
    cls && (
    cls.includes("ProseMirror") ||
    cls.includes("tox-edit") ||
    cls.includes("ck-editor__editable") ||
    cls.includes("monaco-editor") ||
    cls.includes("ql-editor") ||
    cls.includes("wysiwyg")))
    {
      return true;
    }
    cur = cur.parentElement;
  }
  return false;
}


function isContentEditableAttr(el: HTMLElement): boolean {
  const v = el.getAttribute("contenteditable");
  return v === "true" || v === "" || v === "plaintext-only";
}






function readEditorText(target: HTMLElement): string {

  let root: HTMLElement | null = target;
  while (root && !isContentEditableRoot(root)) {
    root = root.parentElement;
  }
  if (!root) {

    return (target.textContent || "").trim().slice(0, 4096);
  }
  try {


    const text = (root as HTMLElement & {innerText?: string;}).innerText;
    if (typeof text === "string" && text.length > 0) {
      return text.trim().slice(0, 4096);
    }
  } catch {

  }
  return (root.textContent || "").trim().slice(0, 4096);
}






function isContentEditableRoot(el: HTMLElement): boolean {
  return el.isContentEditable === true || isContentEditableAttr(el);
}










export function looksLikeCredential(text: string): boolean {
  if (!text || text.length < 8) return false;
  const email = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i;
  const password = /\b[A-Za-z0-9!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]{8,}\b/;
  const apiKey = /\b(?:sk_(?:live|test)_|AKIA|ghp_|gho_|xox[abp]-|ya29\.)[A-Za-z0-9_\-]{16,}\b/;
  return (
    email.test(text) && password.test(text) || apiKey.test(text));

}


export const EDITOR_KEYBINDINGS = { CTRL_ENTER, META_ENTER } as const;