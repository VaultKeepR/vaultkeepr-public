// Shared capture/replay/label invariants. No detector outputs or labels are invented.
import { createHash } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";
import { resolve, relative, isAbsolute } from "node:path";

export const INTENTS = ["login", "signup", "changePassword", "checkout", "identity", "unknown"];
export const FIELD_TYPES = ["username", "email", "password", "newPassword", "currentPassword", "firstName", "lastName", "fullName", "phone", "address", "address2", "zip", "city", "state", "country", "company", "birthDate", "civility", "cardNumber", "cardExpiry", "cardCvv", "cardHolder", "oneTimeCode", "search", "captcha", "ignore", "unknown"];
export const sha256 = value => createHash("sha256").update(value).digest("hex");
const validHash = value => typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
export function checkedUrl(value) {
  if (typeof value !== "string" || value !== value.trim() || !/^https?:\/\//.test(value)) throw new Error("Missing or malformed exact snapshot URL");
  const url = new URL(value);
  if (url.username || url.password) throw new Error("Credential-bearing capture URL refused");
  return value; // Preserve the original token, never normalize it for identity.
}
export function siteKey(site) {
  checkedUrl(site.url);
  if (typeof site.scenario !== "string" || !site.scenario || typeof site.step !== "string" || !site.step) throw new Error("Missing scenario/step identity");
  return JSON.stringify([site.url, site.scenario, site.step]);
}
export function featureHash(site) {
  return sha256(JSON.stringify({ finalUrl: site.finalUrl, page: site.page, forms: site.forms }));
}
export function validateSnapshot(site, dir) {
  const key = siteKey(site);
  checkedUrl(site.finalUrl);
  if (!validHash(site.snapshotHash) || !validHash(site.featuresSha256)) throw new Error("Missing snapshot/feature SHA-256 binding (legacy data is not a measurement)");
  if (!site.htmlFile || typeof site.htmlFile !== "string") throw new Error("Missing HTML snapshot path");
  const file = resolve(dir, site.htmlFile);
  const rel = relative(resolve(dir), file);
  if (rel.startsWith("..") || isAbsolute(rel)) throw new Error("Snapshot path escapes capture directory");
  if (!existsSync(file)) throw new Error("Missing HTML snapshot");
  const html = readFileSync(file, "utf8");
  if (!html.trim() || sha256(html) !== site.snapshotHash) throw new Error("Snapshot SHA-256 mismatch");
  if (featureHash(site) !== site.featuresSha256) throw new Error("Feature SHA-256 mismatch");
  if (!Array.isArray(site.forms) || !site.forms.length) throw new Error("Missing captured forms");
  if (site.unsupportedFrames?.length || site.unsupportedShadowRoots?.length) throw new Error("Uncaptured frame/shadow scope: replay must not count it as correct");
  const ids = new Set();
  for (const form of site.forms) {
    if (!form.formId || ids.has(form.formId) || !Array.isArray(form.fields)) throw new Error("Missing/duplicate form identity");
    ids.add(form.formId);
    for (let i = 0; i < form.fields.length; i++) {
      const field = form.fields[i];
      if (!field.fieldId || ids.has(field.fieldId) || field.index !== i || field.formId !== form.formId) throw new Error("Missing/duplicate/form-local field identity");
      ids.add(field.fieldId);
    }
  }
  return { key, html, file };
}
export function bindLabels(site, labels) {
  if (labels?.parseError || !Array.isArray(labels?.forms) || labels.forms.length !== site.forms.length) throw new Error("Invalid labels: parse error or form count mismatch");
  const forms = labels.forms.map((label, i) => {
    const form = site.forms[i];
    if (!INTENTS.includes(label.intent) || !Number.isFinite(label.confidence) || label.confidence < 0 || label.confidence > 1) throw new Error("Invalid intent/confidence label");
    if (label.formId !== undefined && label.formId !== form.formId) throw new Error("Label form identity mismatch");
    if (!Array.isArray(label.fields) || label.fields.length !== form.fields.length) throw new Error("Missing field labels");
    const indices = new Set();
    const fields = label.fields.map(field => {
      if (!Number.isInteger(field.index) || field.index < 0 || field.index >= form.fields.length || indices.has(field.index) || !FIELD_TYPES.includes(field.type)) throw new Error("Invalid/duplicate form-local field label");
      indices.add(field.index);
      const capturedField = form.fields[field.index];
      if (field.fieldId !== undefined && field.fieldId !== capturedField.fieldId) throw new Error("Label field identity mismatch");
      return { ...field, fieldId: capturedField.fieldId, formId: form.formId };
    });
    if (label.honeypotFieldIndices !== undefined && (!Array.isArray(label.honeypotFieldIndices) || label.honeypotFieldIndices.some(index => !Number.isInteger(index) || index < 0 || index >= form.fields.length))) throw new Error("Invalid honeypot field indices");
    return { ...label, formId: form.formId, fields };
  });
  return { ...labels, forms };
}
export function validateLabelBinding(site, labeled) {
  if (!labeled || siteKey(labeled) !== siteKey(site) || labeled.finalUrl !== site.finalUrl || labeled.snapshotHash !== site.snapshotHash || labeled.featuresSha256 !== site.featuresSha256) throw new Error("Missing/stale label snapshot binding");
  return bindLabels(site, labeled.labels);
}
export function labelsAreCurrent(site, labeled) {
  try { validateLabelBinding(site, labeled); return true; } catch { return false; }
}
export function scopedRuntime(snapshot, raw) {
  if (raw?.hasHook !== true || raw.error || !Array.isArray(raw.runtimeFields) || !raw.runtimeIntent?.type) throw new Error("Missing/failed actual runtime hook observation");
  if (raw.snapshotHash !== snapshot.snapshotHash || raw.featuresSha256 !== snapshot.featuresSha256) throw new Error("Runtime snapshot/feature binding missing or stale");
  const fields = snapshot.forms.flatMap(form => form.fields);
  const assigned = new Set();
  const runtimeFields = raw.runtimeFields.map(field => {
    let candidates;
    if (field.fieldId) candidates = fields.filter(f => f.fieldId === field.fieldId && (!field.formId || f.formId === field.formId));
    else {
      const id = field.selector?.match(/id="([^"]*)"/)?.[1];
      const name = field.selector?.match(/name="([^"]*)"/)?.[1];
      candidates = id ? fields.filter(f => f.id === id) : name ? fields.filter(f => f.name === name) : [];
    }
    if (candidates.length !== 1 || assigned.has(candidates[0].fieldId) || typeof field.type !== "string" || !field.type) throw new Error("Missing/ambiguous runtime field scope (no first name/id match)");
    assigned.add(candidates[0].fieldId);
    return { ...field, fieldId: candidates[0].fieldId, formId: candidates[0].formId, index: candidates[0].index };
  });
  // A page-best intent is not a per-form prediction. Preserve its limited scope.
  const forms = Array.isArray(raw.forms) ? raw.forms : snapshot.forms.length === 1 ? [{ formId: snapshot.forms[0].formId, intent: raw.runtimeIntent.type }] : [];
  return { ...raw, runtimeFields, forms, intentScope: snapshot.forms.length === 1 ? "single-form" : "page-only-unless-explicit-form-predictions" };
}

// Runs synchronously in the browser: CSS-dependent visibility, features and HTML
// are read from the same live DOM turn. Clone pruning never mutates the live page.
export function captureSnapshotInPage() {
  const original = [...document.documentElement.querySelectorAll("*")];
  const clone = document.documentElement.cloneNode(true);
  const copies = [...clone.querySelectorAll("*")];
  const copyFor = new Map(original.map((el, i) => [el, copies[i]]));
  const unsupportedFrames = [], unsupportedShadowRoots = [];
  const own = el => !!el.closest('[data-vk-isolated-host="1"], #vk-overlays-v2-root');
  const visible = el => {
    if (el.type === "hidden") return false;
    for (let ancestor = el; ancestor; ancestor = ancestor.parentElement) {
      const style = getComputedStyle(ancestor);
      if (Element.prototype.hasAttribute.call(ancestor, "hidden") || style.display === "none" || style.visibility === "hidden" || style.visibility === "collapse" || parseFloat(style.opacity) === 0) return false;
    }
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  };
  const formEls = [...document.querySelectorAll("form")].filter(form => !own(form));
  const scopes = formEls.length ? formEls : [document.body];
  const forms = scopes.map((form, formIndex) => {
    const formId = `top/form-${formIndex}`;
    const formCopy = copyFor.get(form);
    formCopy?.setAttribute("data-vk-snapshot-form", formId);
    const inputs = [...(form.tagName === "FORM" ? form.elements : form.querySelectorAll("input, textarea, select"))]
      .filter(el => el.matches("input, textarea, select") && !["submit", "button", "image", "reset"].includes(el.type) && !own(el));
    const fields = inputs.map((el, index) => {
      const fieldId = `${formId}/field-${index}`;
      const fieldCopy = copyFor.get(el);
      const measuredVisible = visible(el);
      const rect = el.getBoundingClientRect();
      fieldCopy?.setAttribute("data-vk-snapshot-field", fieldId);
      fieldCopy?.setAttribute("data-vk-snapshot-visible", measuredVisible ? "1" : "0");
      const labelText = [...(el.labels || [])].map(label => label.textContent.trim()).join(" ");
      return { fieldId, formId, index, frameId: "top", tagName: el.tagName.toLowerCase(), type: el.type || "", id: el.id || "", name: el.name || "", autocomplete: el.autocomplete || "", placeholder: el.getAttribute("placeholder") || "", ariaLabel: el.getAttribute("aria-label") || "", labelText, visible: measuredVisible, rect: { x: rect.x, y: rect.y, width: measuredVisible ? rect.width : 0, height: measuredVisible ? rect.height : 0 } };
    });
    return { formId, frameId: "top", selector: `[data-vk-snapshot-form="${formId}"]`, action: form.action || "", method: form.method || "", buttonTexts: [...form.querySelectorAll('button[type="submit"], input[type="submit"], button:not([type])')].map(button => (button.textContent || button.value || "").trim()).filter(Boolean), fields, fieldCount: fields.length };
  });
  // Measure while stylesheets remain active. Keep hidden fields, with their measured
  // visibility, so negative labels and abstention remain testable in a replay.
  for (const el of original) {
    if (own(el)) { copyFor.get(el)?.remove(); continue; }
    if (el.tagName === "IFRAME") unsupportedFrames.push({ src: el.src, name: el.name });
    if (el.shadowRoot) unsupportedShadowRoots.push({ id: el.id, tag: el.tagName });
  }
  for (const el of clone.querySelectorAll('script, noscript, template, svg, canvas, video, audio, iframe, [data-vk-isolated-host="1"], #vk-overlays-v2-root')) el.remove();
  // CSS is retained; no "remove link, then getComputedStyle" ordering bias.
  const html = `<!DOCTYPE html>\n${clone.outerHTML}`;
  const page = { title: document.title || "", headings: [...document.querySelectorAll("h1,h2,h3")].filter(el => !own(el)).map(el => el.textContent.trim()).filter(Boolean), meta: document.querySelector('meta[name="description"]')?.getAttribute("content") || "", url: location.href };
  return { html, finalUrl: location.href, page, forms, unsupportedFrames, unsupportedShadowRoots, geometry: "chromium-measured-before-clone-pruning" };
}

/** @param {any} win @param {Map<string, {x:number,y:number,width:number,height:number}> | null} [geometry] */
export function installReplayGeometry(win, geometry = null) {
  const gcs = win.getComputedStyle.bind(win);
  win.Element.prototype.getBoundingClientRect = function () {
    let hidden = this.type === "hidden" || this.getAttribute("data-vk-snapshot-visible") === "0";
    for (let el = this; el && !hidden; el = el.parentElement) {
      const style = gcs(el);
      hidden = win.Element.prototype.hasAttribute.call(el, "hidden") || style.display === "none" || style.visibility === "hidden" || style.visibility === "collapse" || parseFloat(style.opacity) === 0;
    }
    const measured = geometry?.get(this.getAttribute("data-vk-snapshot-field"));
    const x = measured?.x ?? 10, y = measured?.y ?? 10;
    const width = hidden ? 0 : measured?.width ?? 120, height = hidden ? 0 : measured?.height ?? 24;
    return { x, y, top: y, left: x, right: x + width, bottom: y + height, width, height, toJSON() { return { x, y, width, height }; } };
  };
}
export function exposeReplayGlobals(win) {
  for (const name of ["document", "window"]) globalThis[name] = name === "document" ? win.document : win;
  globalThis.getComputedStyle = win.getComputedStyle.bind(win);
  for (const name of ["Element", "HTMLElement", "HTMLInputElement", "HTMLSelectElement", "HTMLTextAreaElement", "HTMLFormElement", "Document", "DocumentFragment", "ShadowRoot", "Node", "MutationObserver", "Event", "CustomEvent", "FocusEvent", "InputEvent", "MouseEvent", "KeyboardEvent"]) globalThis[name] = win[name];
}
