










export interface RichEditorFillResult {
  ok: boolean;

  strategy: "execCommand" | "textContent";
}




















function isStructuredEditor(root: HTMLElement): boolean {
  try {
    if (root.hasAttribute("data-slate-editor")) return true;
    if (root.closest("[data-slate-editor]")) return true;
    const cls = (root.className || "").toLowerCase();
    return /(^|\s)(prosemirror|ql-editor|mce-content-body|ck-content|ck-editor__editable|tox-edit|slate)(\s|$)/i.test(
      cls
    );
  } catch {
    return false;
  }
}

export function fillContentEditable(
root: HTMLElement,
value: string)
: RichEditorFillResult {
  if (!root || !value) return { ok: false, strategy: "execCommand" };

  const oldValue = (root.textContent || "").trim();
  if (oldValue === value) return { ok: true, strategy: "execCommand" };


  try {
    root.focus();
  } catch (_) {

  }

  const sel = window.getSelection();
  if (sel) {
    try {
      sel.removeAllRanges();
      const range = document.createRange();
      const lastChild = root.lastChild;
      if (lastChild) {
        range.setStartAfter(lastChild);
      } else {
        range.selectNodeContents(root);
      }
      range.collapse(false);
      sel.addRange(range);
    } catch (_) {

    }
  }


  let execOk = false;
  try {
    document.execCommand("selectAll", false);


    execOk = !!document.execCommand("insertText", false, value);
  } catch (_) {

    execOk = false;
  }


  try {
    root.dispatchEvent(
      new InputEvent("input", {
        bubbles: true,
        cancelable: true,
        inputType: "insertFromPaste",
        data: value
      })
    );
  } catch (_) {
    root.dispatchEvent(new Event("input", { bubbles: true }));
  }


  const afterExec = (root.textContent || "").trim();
  if (!afterExec || afterExec === oldValue) {



    if (isStructuredEditor(root)) {
      return { ok: false, strategy: "execCommand" };
    }
    root.textContent = value;
    try {
      root.dispatchEvent(
        new InputEvent("input", {
          bubbles: true,
          cancelable: true,
          inputType: "insertFromPaste",
          data: value
        })
      );
    } catch (_) {
      root.dispatchEvent(new Event("input", { bubbles: true }));
    }
    return { ok: true, strategy: "textContent" };
  }

  return { ok: execOk, strategy: "execCommand" };
}




const EDITOR_CLASSES = [
"ql-editor",
"mce-content-body",
"ck-content",
"ck-editor__editable",
"ProseMirror",
"tox-edit",
"monaco-editor",
"wysiwyg"];







export function isRichEditor(el: HTMLElement): boolean {

  const attr = el.getAttribute("contenteditable");
  if (attr === "true" || attr === "" || attr === "plaintext-only") return true;

  if (el.isContentEditable === true) return true;


  const cls = (el.className || "").toString();
  const tag = el.tagName.toLowerCase();
  for (const c of EDITOR_CLASSES) {
    if (cls.includes(c)) return true;
  }


  if (el.hasAttribute("data-slate-editor")) return true;


  if (tag === "ckeditor" || tag === "quill-editor") return true;

  return false;
}





export function findRichEditorRoot(el: HTMLElement): HTMLElement | null {
  if (isRichEditor(el)) return el;
  let cur: HTMLElement | null = el.parentElement;
  while (cur) {
    if (isRichEditor(cur)) return cur;
    cur = cur.parentElement;
  }
  return null;
}