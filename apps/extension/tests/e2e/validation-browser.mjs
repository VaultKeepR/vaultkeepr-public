/* eslint-env browser, node */
// Compiled-content fixture probes. Not an installed-extension test.
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";

export const EXTENSION_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
export const extensionPath = () => resolve(EXTENSION_DIR, process.env.EXTENSION_PATH || "dist");
export function loadContent() {
  const artifact = extensionPath();
  const bytes = readFileSync(resolve(artifact, "content.js"));
  if (!bytes.length) throw new Error("Empty content.js artifact");
  return { artifact, code: bytes.toString("utf8"), sha256: createHash("sha256").update(bytes).digest("hex") };
}
export function timeoutMs() {
  const value = Number(process.env.FILL_TIMEOUT_MS || 8000);
  if (!Number.isInteger(value) || value <= 0 || value > 120000) throw new Error("Invalid FILL_TIMEOUT_MS");
  return value;
}
export const hostSelector = '[data-vk-isolated-host="1"]';
export const dialogSelector = `${hostSelector} [role="dialog"], ${hostSelector} [data-vk-totp], ${hostSelector} [data-vk-totp-hint]`;
const kindAttrs = { login: "data-vk-login", signup: "data-vk-signup", checkout: "data-vk-card", identity: "data-vk-identity", changePassword: "data-vk-change-password", totp: "data-vk-totp", generate: "data-vk-generate" };
export function typedDialog(kind) {
  const attr = kindAttrs[kind];
  if (!attr) throw new Error(`Unknown overlay kind ${kind}`);
  return `${hostSelector} [${attr}][role="${kind === "totp" ? "status" : "dialog"}"]`;
}

export async function mockExtensionAPI(context, entries) {
  await context.addInitScript((fakeEntries) => {
    const storageData = {};
    const storage = {
      get(keys, callback) { const data = { ...storageData }; if (callback) { setTimeout(() => callback(data), 0); return undefined; } return Promise.resolve(data); },
      set(data, callback) { Object.assign(storageData, data); if (callback) { setTimeout(callback, 0); return undefined; } return Promise.resolve(); },
      remove(keys, callback) { for (const key of [].concat(keys)) delete storageData[key]; if (callback) { setTimeout(callback, 0); return undefined; } return Promise.resolve(); }
    };
    window.__vkValidationMessages = [];
    window.chrome = {
      ...window.chrome,
      runtime: {
        id: "synthetic-fixture-content-probe",
        getURL: path => `${location.origin}/__extension-fixture/${path}`,
        lastError: undefined,
        onMessage: { addListener() {}, removeListener() {} },
        sendMessage(message, callback) {
          window.__vkValidationMessages.push(message?.type);
          // The mock supplies data only; it never fills any site field.
          const response = message?.type === "GET_VAULT_ENTRIES" ? { entries: fakeEntries, locked: false } :
            message?.type === "GET_VAULT_STATUS" ? { locked: false } :
            message?.type === "GET_TOTPS_FOR_SITE" ? { entries: [{ id: "totp-test", label: "Synthetic OTP", code: "123456" }], remaining: 30, period: 30 } :
            message?.type === "GET_TOTP_FOR_SITE" ? { code: "123456", remaining: 30, period: 30 } : { ok: true };
          if (callback) { setTimeout(() => callback(response), 0); return undefined; }
          return Promise.resolve(response);
        }
      },
      storage: { local: storage, session: storage, onChanged: { addListener() {}, removeListener() {} } },
      action: { openPopup: () => Promise.resolve() }
    };
  }, entries);
}

// Observe every site input (including hidden inputs, selects and open shadows).
// WeakMap identities survive DOM reordering. No expected value is assigned here.
export async function snapshotFields(page, selectors = []) {
  return page.evaluate((wanted) => {
    if (!window.__vkValidationJournal) {
      const journal = window.__vkValidationJournal = {
        ids: new WeakMap(), nextId: 0, touched: new Set(), roots: new WeakSet(), clicks: [], overlaySeen: false
      };
      const scan = () => {
        const visit = root => {
          if (!journal.roots.has(root)) {
            journal.roots.add(root);
            for (const type of ["input", "change"]) root.addEventListener(type, event => {
              const target = event.composedPath().find(el => el?.matches?.("input, select, textarea, [contenteditable=true]"));
              if (target && journal.ids.has(target)) journal.touched.add(journal.ids.get(target));
            }, true);
          }
          for (const el of root.querySelectorAll("*")) {
            if (el.matches('[data-vk-isolated-host="1"]')) {
              for (const dialog of el.shadowRoot?.querySelectorAll('[role="dialog"], [data-vk-totp], [data-vk-totp-hint]') || []) {
                const s = getComputedStyle(dialog); const r = dialog.getBoundingClientRect();
                if (r.width > 0 && r.height > 0 && s.display !== "none" && s.visibility !== "hidden" && Number(s.opacity) !== 0) journal.overlaySeen = true;
              }
              continue;
            }
            if (el.closest('[data-vk-isolated-host="1"], #vk-overlays-v2-root')) continue;
            if (el.matches('input, select, textarea, [contenteditable="true"]') && !journal.ids.has(el)) journal.ids.set(el, `field-${++journal.nextId}`);
            if (el.shadowRoot) visit(el.shadowRoot);
            if (el.tagName === "IFRAME") { try { if (el.contentDocument) visit(el.contentDocument); } catch {} }
          }
        };
        visit(document);
        journal.animationFrame = requestAnimationFrame(scan);
      };
      scan();
    }
    const journal = window.__vkValidationJournal;
    const fields = {}, matches = new Map(wanted.map(sel => [sel, []])), unobservedFrames = [];
    const visit = root => {
      for (const el of root.querySelectorAll("*")) {
        if (el.matches('[data-vk-isolated-host="1"]') || el.closest('#vk-overlays-v2-root')) continue;
        if (el.matches('input, select, textarea, [contenteditable="true"]')) {
          if (!journal.ids.has(el)) journal.ids.set(el, `field-${++journal.nextId}`);
          const id = journal.ids.get(el);
          fields[id] = {
            value: "value" in el ? String(el.value) : el.textContent || "",
            checked: "checked" in el ? !!el.checked : null,
            identity: { tag: el.tagName.toLowerCase(), id: el.id, name: el.getAttribute("name"), type: el.getAttribute("type") }
          };
          for (const selector of wanted) if (el.matches(selector)) matches.get(selector).push(id);
        }
        if (el.shadowRoot) visit(el.shadowRoot);
        if (el.tagName === "IFRAME") {
          try { if (el.contentDocument) visit(el.contentDocument); else unobservedFrames.push(el.src || "inaccessible iframe"); }
          catch { unobservedFrames.push(el.src || "inaccessible iframe"); }
        }
      }
    };
    visit(document);
    const targets = {}, missingTargets = [];
    for (const [selector, found] of matches) {
      if (found.length === 1) targets[selector] = found[0];
      else missingTargets.push({ selector, count: found.length });
    }
    return { fields, targets, missingTargets, unobservedFrames, touched: [...journal.touched], overlaySeen: journal.overlaySeen };
  }, selectors);
}

export async function observeOverlay(page) {
  return page.locator(dialogSelector).evaluateAll(dialogs => {
    const attrs = { login: "data-vk-login", signup: "data-vk-signup", checkout: "data-vk-card", identity: "data-vk-identity", changePassword: "data-vk-change-password", totp: "data-vk-totp", generate: "data-vk-generate" };
    const visible = dialogs.filter(el => {
      const s = getComputedStyle(el); const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && s.display !== "none" && s.visibility !== "hidden" && Number(s.opacity) !== 0;
    });
    const dialog = visible.length === 1 ? visible[0] : null;
    const kind = dialog ? Object.entries(attrs).find(([, attr]) => dialog.hasAttribute(attr))?.[0] || "unidentified" : "";
    return { kind, visible: !!dialog, count: visible.length, seen: visible.length > 0 || !!window.__vkValidationJournal?.overlaySeen };
  });
}

// Playwright's "visible" ignores opacity, while a typed overlay enters with a
// keyframe that starts at opacity 0. Wait until the oracle's own visibility
// definition (one rendered, non-transparent dialog of the expected kind) is
// satisfied before judging, instead of racing the entrance animation.
export async function waitForTypedOverlay(page, kind, timeout = timeoutMs()) {
  const deadline = Date.now() + timeout;
  let overlay = await observeOverlay(page);
  while ((!overlay.visible || overlay.kind !== kind) && Date.now() < deadline) {
    await page.waitForTimeout(20);
    overlay = await observeOverlay(page);
  }
  return overlay;
}

export async function mouseClick(page, selector, timeout = timeoutMs()) {
  const target = page.locator(selector);
  await target.waitFor({ state: "visible", timeout });
  if (await target.count() !== 1) throw new Error(`Ambiguous mouse target ${selector}`);
  await target.scrollIntoViewIfNeeded({ timeout });
  // Allow the overlay's entrance animation to settle before native hit testing.
  await page.waitForTimeout(180);
  const token = `${selector}:${Date.now()}`;
  const point = await target.evaluate((el, clickToken) => {
    const r = el.getBoundingClientRect(); const s = getComputedStyle(el);
    if (r.width <= 0 || r.height <= 0 || s.pointerEvents === "none" || el.disabled) throw new Error("Mouse target is not interactive");
    const x = r.x + r.width / 2, y = r.y + r.height / 2;
    let hit = document.elementFromPoint(x, y);
    while (hit?.shadowRoot) {
      const deeper = hit.shadowRoot.elementFromPoint(x, y);
      if (!deeper || deeper === hit) break;
      hit = deeper;
    }
    if (hit !== el && !el.contains(hit)) throw new Error("Mouse target is obscured or misses hit testing");
    el.addEventListener("click", event => {
      if (event.isTrusted && event.composedPath().includes(el)) window.__vkValidationJournal?.clicks.push(clickToken);
    }, { once: true, capture: true });
    return { x, y };
  }, token);
  await page.mouse.move(point.x, point.y);
  await page.mouse.down();
  await page.waitForTimeout(50);
  await page.mouse.up();
  const clicked = await page.evaluate(t => !!window.__vkValidationJournal?.clicks.includes(t), token);
  if (!clicked) throw new Error(`No trusted click received by ${selector}`);
  return true;
}

export function syntheticEntries(url) {
  return [
    { id: "test-1", url, username: "user@test.com", email: "user@test.com", password: "Secret123!", folder: "identifiants" },
    { id: "card-1", url, username: "Jane Doe", password: "4111111111111111", folder: "cartes", notes: JSON.stringify({ brand: "visa", last4: "1111", cardholderName: "Jane Doe", expiry: "12/28", cvv: "123" }) },
    { id: "identity-1", url, username: "Jane Doe", folder: "identites", notes: JSON.stringify({ firstName: "Jane", lastName: "Doe", email: "jane@test.com", phone: "+33123456789", address: "1 rue de Test", address2: "Apt 2", city: "Paris", zip: "75001", state: "IDF", country: "FR", company: "Test Company", birthDate: "1990-02-03" }) }
  ];
}
