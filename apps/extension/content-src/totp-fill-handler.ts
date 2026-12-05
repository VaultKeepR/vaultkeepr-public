






import { simulateUserFill } from "./fill-handler";
import { isTotpField, findTotpInput } from "./totp-detector";
import { setActiveLoginAnchor } from "./utils";
import { showTotpOverlay, showNoTotpHint } from "./overlays-v2/shims/legacy";

export interface TotpEntry {
  id: string;
  label: string;
  url?: string;
  code: string;
}

export interface TotpFillOptions {

  autoFill?: boolean;

  entryId?: string;

  target?: HTMLInputElement | null;

  showOverlay?: boolean;

  fieldRect?: {top: number;left: number;width: number;height: number;} | null;

  sourceFrameId?: number | null;

  // false : pas d'indice « aucun code » (demande automatique au chargement, sans action de l'utilisateur)
  hintWhenEmpty?: boolean;
}

function sendGetTotps(
url: string,
entryId?: string,
username?: string)
: Promise<{
  entries: TotpEntry[];
  remaining: number;
  period: number;
} | null> {
  return new Promise((resolve) => {
    if (!chrome.runtime?.id) {
      resolve(null);
      return;
    }
    chrome.runtime.sendMessage(
      { type: "GET_TOTPS_FOR_SITE", url, entryId, username },
      (res) => {
        if (chrome.runtime.lastError) {
          resolve(null);
          return;
        }
        const list = Array.isArray(res?.entries) ? res.entries : [];
        resolve({
          entries: list.map((e: TotpEntry) => ({
            id: String(e.id),
            label: String(e.label || e.url || ""),
            url: e.url,
            code: String(e.code || "")
          })),
          remaining: Number(res?.remaining) || 30,
          period: Number(res?.period) || 30
        });
      }
    );
  });
}





function getCapturedUsername(): Promise<string | null> {
  return new Promise((resolve) => {
    try {
      const host = location.hostname;
      chrome.storage.local.get(
        ["vk_pending_login_username_" + host],
        (res) => {
          const v = res?.["vk_pending_login_username_" + host];
          resolve(v ? String(v) : null);
        }
      );
    } catch (_) {
      resolve(null);
    }
  });
}

export function fillTotpCode(
code: string,
target?: HTMLInputElement | null)
: boolean {
  const el =
  target || (
  document.activeElement instanceof HTMLInputElement ?
  document.activeElement :
  null) ||
  findTotpInput();

  if (!el || !isTotpField(el)) {
    return false;
  }

  setActiveLoginAnchor(el);
  simulateUserFill(el, code);



  setTimeout(() => {
    try {
      const form = el.closest("form");
      if (!form) return;




      const action = (form.getAttribute("action") || "").trim();
      if (action) {
        try {
          const actionHost = new URL(
            new URL(action, window.location.href).toString()
          ).hostname.replace(/^www\./, "").toLowerCase();
          const pageHost = window.location.hostname.
          replace(/^www\./, "").
          toLowerCase();
          if (actionHost !== pageHost) return;
        } catch {
          return;
        }
      }
      form.submit();
    } catch {

    }
  }, 250);

  return true;
}





export async function getTotpEntriesForSite(
entryId?: string)
: Promise<TotpEntry[]> {
  const data = await sendGetTotps(location.href, entryId);
  return data?.entries || [];
}

export async function requestAndFillTotp(
options: TotpFillOptions = {})
: Promise<boolean> {
  const { autoFill = true, entryId, target, showOverlay = true, fieldRect, sourceFrameId, hintWhenEmpty = true } = options;
  const el = target || findTotpInput();
  if (target) setActiveLoginAnchor(target);



  const capturedUsername = await getCapturedUsername();

  const data = await sendGetTotps(location.href, entryId, capturedUsername || undefined);
  const entries = data?.entries || [];
  const remaining = data?.remaining ?? 30;
  const period = data?.period ?? 30;

  if (entries.length === 0) {


    if (showOverlay && hintWhenEmpty) {
      try {
        showNoTotpHint();
      } catch (_) {}
    }
    return false;
  }





  const primary = entries[0];
  if (autoFill && el && (entryId || capturedUsername || entries.length === 1)) {
    simulateUserFill(el, primary.code);
    setActiveLoginAnchor(el);
  }
  if (showOverlay) {
    showTotpOverlay(
      primary.code,
      remaining,
      period,
      undefined,
      el || undefined,
      primary.id,
      entries,
      fieldRect,
      sourceFrameId ?? null
    );
  }
  return true;
}

// Champ de code déjà focalisé au chargement (autofocus) : aucun focusin n'a lieu pour lui, donc
// l'overlay ne s'ouvrirait jamais. Demande les codes sans rien remplir, une fois par champ, et
// seulement dans la frame principale (pas de doublon dans les iframes).
const autofocusRequested = new WeakSet<HTMLInputElement>();

export function requestTotpForFocusedField(): void {
  if (window.top !== window) return;
  const el = document.activeElement;
  if (!(el instanceof HTMLInputElement) || autofocusRequested.has(el)) return;
  if (!isTotpField(el)) return;
  autofocusRequested.add(el);
  void requestAndFillTotp({ autoFill: false, target: el, showOverlay: true, hintWhenEmpty: false });
}
