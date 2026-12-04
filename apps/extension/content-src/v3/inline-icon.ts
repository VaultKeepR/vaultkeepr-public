import { logger } from "@vaultkeepr/logger";
import { enumerateLoginPairs, isLikelySearchOrFilterInput, isTrulyVisible } from "../login-detect";
import { onLoginFieldInteraction } from "../overlays-v2/shims/legacy";
import { ensureIsolatedHost } from "./custom-elements";
import { isHoneypot } from "./detection/honeypot";

// Inline field icons — VaultKeepR presence INSIDE credential fields, the
// signature Bitwarden/ProtonPass UX. Each visible username/password field
// gets a small floating icon (isolated shadow host, pointer-events auto —
// the host itself is pointer-events:none and pointer-events inherits, so
// every icon MUST re-enable it). Click opens the credential picker anchored
// to the field.

const ICON_SIZE = 22;
const FIELD_DATA_FLAG = "data-vk-inline-icon-field";
const ICON_DATA_FLAG = "data-vk-inline-icon";

const iconedFields = new WeakSet<HTMLElement>();
type InlineIcon = { icon: HTMLButtonElement; field: HTMLElement; releaseRootScroll?: () => void };
const liveIcons: InlineIcon[] = [];
const shadowScrollOwners = new Map<ShadowRoot, number>();
const mutationRoots = new Set<ShadowRoot>();
const MUTATION_OPTIONS: MutationObserverInit = {
  childList: true,
  subtree: true,
  attributes: true,
  attributeFilter: ["class", "style", "hidden", "disabled", "readonly", "type", "autocomplete"]
};
let mutationObserver: MutationObserver | null = null;
let ownerDocument: Document | null = null;
let scanScheduled = false;
let repositionScheduled = false;
let initialized = false;

function detectRTL(): boolean {
  try {
    return document.documentElement?.getAttribute("dir") === "rtl" ||
      (typeof getComputedStyle === "function" && getComputedStyle(document.documentElement).direction === "rtl");
  } catch {
    return false;
  }
}

function subscribeToRootScroll(field: HTMLElement): () => void {
  const roots: ShadowRoot[] = [];
  let node: Node = field;
  while (true) {
    const root = node.getRootNode();
    if (!(root instanceof ShadowRoot)) break;
    roots.push(root);
    if (!mutationRoots.has(root)) {
      mutationRoots.add(root);
      mutationObserver?.observe(root, MUTATION_OPTIONS);
    }
    const owners = shadowScrollOwners.get(root) ?? 0;
    if (owners === 0) root.addEventListener("scroll", scheduleReposition, { passive: true, capture: true });
    shadowScrollOwners.set(root, owners + 1);
    node = root.host;
  }
  let released = false;
  return () => {
    if (released) return;
    released = true;
    for (const root of roots) {
      const owners = (shadowScrollOwners.get(root) ?? 1) - 1;
      if (owners > 0) shadowScrollOwners.set(root, owners);
      else {
        shadowScrollOwners.delete(root);
        root.removeEventListener("scroll", scheduleReposition, true);
      }
    }
  };
}

function isIconTarget(field: HTMLElement, allowExisting = false): boolean {
  if (field.tagName !== "INPUT" && field.tagName !== "TEXTAREA") return false;
  const type = (field as HTMLInputElement).type?.toLowerCase?.() ?? "";
  if (!["text", "email", "tel", "password", ""].includes(type)) return false;
  if (!isTrulyVisible(field)) return false;
  const input = field as HTMLInputElement | HTMLTextAreaElement;
  if (input.readOnly || input.disabled) return false;
  if (isLikelySearchOrFilterInput(field as HTMLInputElement)) return false;
  try { if (isHoneypot(field as HTMLInputElement)) return false; } catch {}
  if (!allowExisting && iconedFields.has(field)) return false;
  return true;
}

function buildIcon(field: HTMLElement, rtl: boolean): HTMLButtonElement | null {
  const host = ensureIsolatedHost();
  if (!host) return null;
  // Field icons live inside the isolated host shadow (never visible to the
  // page), so content-world creation is correct and safe — unlike the overlay
  // host itself, which the page CAN see and must therefore be page-world
  // (see createIsolatedHost).
  const icon = document.createElement("button") as HTMLButtonElement;
  icon.type = "button";
  icon.setAttribute(ICON_DATA_FLAG, "1");
  icon.setAttribute("aria-label", "VaultKeepR");
  icon.title = "VaultKeepR";
  icon.innerHTML =
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">' +
    '<rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>' +
    '<path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>';
  icon.setAttribute("style", [
    "position:fixed",
    "z-index:2147483000",
    `width:${ICON_SIZE}px`,
    `height:${ICON_SIZE}px`,
    "border:none",
    "border-radius:6px",
    "padding:0",
    "cursor:pointer",
    "pointer-events:auto",
    "display:flex",
    "align-items:center",
    "justify-content:center",
    "background:linear-gradient(145deg,#e36a64 0%,#a83232 100%)",
    "box-shadow:0 1px 6px rgba(0,0,0,0.35)",
    "opacity:0.92",
    "transition:opacity 0.15s ease, transform 0.12s ease"
  ].join(";"));
  icon.addEventListener("mouseenter", () => { icon.style.opacity = "1"; });
  icon.addEventListener("mouseleave", () => { icon.style.opacity = "0.92"; });
  icon.addEventListener("click", (e) => {
  e.preventDefault();
  e.stopPropagation();
  try {
    // DIAG(spa-picker): temporary — who opens the picker on icon click.
    try { (ownerDocument || document).documentElement.setAttribute("data-vk-sdiag-iconclick", JSON.stringify({ field: field.id || (field as HTMLInputElement).name || "?", connected: field.isConnected, t: Date.now() })); } catch {}
    logger.debug("[VK] inline icon clicked -> open credential picker");
    onLoginFieldInteraction(undefined, undefined, undefined, field, true);
    } catch (err) {
      logger.error("[VK] inline icon open failed:", err);
    }
  });
  // anchor metadata for repositioning
  (icon as unknown as Record<string, unknown>).__vkField = field;
  (icon as unknown as Record<string, unknown>).__vkRTL = rtl;
  host.shadow.appendChild(icon);
  iconedFields.add(field);
  field.setAttribute(FIELD_DATA_FLAG, "1");
  liveIcons.push({ icon, field, releaseRootScroll: subscribeToRootScroll(field) });
  return icon;
}

function removeIcon(entry: InlineIcon): void {
  entry.icon.remove();
  entry.releaseRootScroll?.();
  iconedFields.delete(entry.field);
  entry.field.removeAttribute(FIELD_DATA_FLAG);
}

function repositionIcon(entry: InlineIcon): boolean {
  const field = entry.field;
  if (!field.isConnected || !entry.icon.isConnected || !isIconTarget(field, true)) {
    removeIcon(entry);
    return false;
  }
  const rtl = entry.icon.getAttribute("data-vk-rtl") === "1";
  let rect: DOMRect;
  try { rect = field.getBoundingClientRect(); } catch { removeIcon(entry); return false; }
  if (rect.width === 0 && rect.height === 0) { removeIcon(entry); return false; }
  const top = rect.top + Math.max(1, (rect.height - ICON_SIZE) / 2);
  const left = rtl ? rect.left + 6 : rect.right - ICON_SIZE - 6;
  // No clamping: a fixed-position icon clamped to the viewport stays
  // floating on screen after its field scrolled out (user-reported bug).
  // Negative coords keep it glued to the field, off-screen with it.
  entry.icon.style.top = `${top}px`;
  entry.icon.style.left = `${left}px`;
  return true;
}

function scheduleReposition(): void {
  if (ownerDocument !== document || !document.body) return;
  if (repositionScheduled) return;
  repositionScheduled = true;
  requestAnimationFrame(() => {
    repositionScheduled = false;
    if (ownerDocument !== document || !document.body) return;
    const rtl = detectRTL();
    for (let i = liveIcons.length - 1; i >= 0; i--) {
      const entry = liveIcons[i];
      entry.icon.setAttribute("data-vk-rtl", rtl ? "1" : "0");
      if (!repositionIcon(entry)) liveIcons.splice(i, 1);
    }
  });
}

function scheduleScan(): void {
  if (ownerDocument !== document || !document.body) return;
  if (scanScheduled) return;
  scanScheduled = true;
  requestAnimationFrame(() => {
    scanScheduled = false;
    if (ownerDocument !== document || !document.body) return;
    try { scanIcons(); } catch (e) { logger.error("[VK] inline icon scan failed:", e); }
  });
}

function scanIcons(): void {
  const rtl = detectRTL();
  let reconnectObserver = false;
  for (const root of mutationRoots) {
    if (!root.host.isConnected) {
      mutationRoots.delete(root);
      reconnectObserver = true;
    }
  }
  if (reconnectObserver && mutationObserver) {
    mutationObserver.disconnect();
    mutationObserver.observe(document, MUTATION_OPTIONS);
    for (const root of mutationRoots) mutationObserver.observe(root, MUTATION_OPTIONS);
  }
  // Remove stale ownership before attempting to add a revealed/reused field.
  for (let i = liveIcons.length - 1; i >= 0; i--) {
    if (!repositionIcon(liveIcons[i])) liveIcons.splice(i, 1);
  }
  const seen = new Set<HTMLElement>();
  const add = (field: HTMLElement | null | undefined) => {
    if (!field || seen.has(field)) return;
    seen.add(field);
    if (!isIconTarget(field)) return;
    const icon = buildIcon(field, rtl);
    if (icon) {
      icon.setAttribute("data-vk-rtl", rtl ? "1" : "0");
      repositionIcon({ icon, field });
    }
  };
  try {
    for (const pair of enumerateLoginPairs()) {
      add(pair.usernameInput as HTMLElement);
      add(pair.passwordInput as HTMLElement);
    }
  } catch (e) {
    logger.error("[VK] inline icon pair scan failed:", e);
  }
  // Standalone password fields not covered by pairs
  try {
    const pws = document.querySelectorAll<HTMLInputElement>('input[type="password"]');
    for (const pw of Array.from(pws)) {
      if (!iconedFields.has(pw)) add(pw);
    }
  } catch {}
  scheduleReposition();
}

export function initInlineIcons(): void {
  if (initialized) return;
  initialized = true;
  try {
    if (typeof window === "undefined" || typeof document === "undefined") return;
    if (!document.body) return;
    ownerDocument = document;
    if (typeof MutationObserver !== "undefined") {
      mutationObserver = new MutationObserver((records) => {
        if (records.some((record) => !(record.target instanceof Element &&
          record.target.closest("[data-vk-isolated-host='1']")))) scheduleScan();
      });
      mutationObserver.observe(document, MUTATION_OPTIONS);
    }
    logger.debug("[VK] inline icons init");
    scheduleScan();

    window.addEventListener("scroll", scheduleReposition, { passive: true, capture: true });
    window.addEventListener("resize", scheduleReposition, { passive: true });
    // New fields appear after SPA renders / wizard steps — rescan on focus
    document.addEventListener("focusin", scheduleScan, true);
    document.addEventListener("focusout", () => scheduleReposition(), true);
  } catch (e) {
    logger.error("[VK] inline icons init failed:", e);
  }
}