











import { logger } from "@vaultkeepr/logger";
import { overlayManager } from "../core/OverlayManager";
import { getActiveAnchor } from "../core/useAnchor";
import { recordConfidenceSuppression } from "../../v3/detection/telemetry";
import type { OverlayOpenOptions, OverlayKind } from "../core/types";























export type OverlayDecision = "suppress" | "log_doubt" | "open";

export function decideOverlayAction(confidence: number): OverlayDecision {
  if (confidence >= 60) return "open";
  if (confidence >= 30) return "log_doubt";
  return "suppress";
}

function notMigrated(name: string): never {
  throw new Error(
    `Overlay "${name}" is not yet migrated to overlays-v2. ` +
    `Implement it in apps/extension/content-src/overlays-v2/overlays/${name}/.`
  );
}

function open<TProps>(
kind: OverlayKind,
options?: OverlayOpenOptions<TProps>,
request?: () => boolean)
: void {
  overlayManager.open(kind, options, request);
}

function deepActiveElement(): Element | null {
  let active = document.activeElement;
  while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
  return active;
}

function isOwnOverlayElement(element: Element | null): boolean {
  let node = element;
  while (node) {
    if (node.closest("[data-vk-isolated-host='1']")) return true;
    const root = node.getRootNode();
    node = root instanceof ShadowRoot ? root.host : null;
  }
  return false;
}

function beginAnchoredRequest(kind: OverlayKind, anchor?: HTMLElement | null): () => boolean {
  const ownsRequest = overlayManager.beginRequest(kind);
  const pageHref = window.location.href;
  const initialFocus = deepActiveElement();
  return () => {
    if (!ownsRequest() || window.location.href !== pageHref || (anchor && !anchor.isConnected)) return false;
    const focus = deepActiveElement();
    return !anchor || focus === initialFocus || focus === anchor ||
      (focus != null && anchor.contains(focus)) || isOwnOverlayElement(focus);
  };
}



export function showAutosaveToast(message: string, durationMs = 3000): void {
  open("toast", { props: { message, durationMs } });
}

export function showLockedOverlay(): void {
  open("locked", {});
}
export function hideLockedOverlay(): void {
  overlayManager.close("locked");
}

export function showPhishingAlert(reason: string): boolean {


  open("phishing", { props: { reason } });
  return true;
}
export function hidePhishingAlert(): void {
  overlayManager.close("phishing");
}







export function showPhishingBlock(opts: {
  host: string;
  legitimateDomain?: string;
  type: "blocklist" | "fuzzy";
  onContinue?: () => void;
  onGoLegit?: (legit: string) => void;
}): void {
  open<typeof opts>("phishingBlock", {
    props: opts,
    priority: 200
  });
}
export function hidePhishingBlock(): void {
  overlayManager.close("phishingBlock");
}

export function triggerTosAnalysis(): void {






  void import("../../tos-analyzer").then((m) => m.triggerTosAnalysis());
}
export function dismissTosBanner(): void {
  overlayManager.close("tos");
}













export function showSignupOverlay(
anchor?: HTMLElement | null,
bypassJustClosed = false)
: void {
  open("signup", { props: { anchor: anchor ?? null }, bypassJustClosed });
}









export function showPasskeyOverlay(
entries: Array<{id: string;label: string;rpId?: string;created?: number;}>,
rpId?: string)
: void {
  open("passkey", { props: { entries, rpId } });
}





















export function showSavePrompt(
kind: "add" | "update" = "add",
form: HTMLFormElement | null = null,
data?: {url: string;username: string;password: string;})
: void {
  type SavePromptProps = {
    kind: "add" | "update";
    data: {url: string;username: string;password: string;};
    form: HTMLFormElement | null;
  };
  if (data) {





    open<SavePromptProps>("savePrompt", { props: { kind, data, form } });
    return;
  }




  const isCurrent = beginAnchoredRequest("savePrompt");
  open<SavePromptProps>("savePrompt", {
    props: { kind, data: { url: location.href, username: "", password: "" }, form }
  }, isCurrent);
  void import("../../autosave-observer").then(({ getPendingSaveData }) => {
    if (!isCurrent()) return;
    const snapshotted = getPendingSaveData();
    const resolved =
    snapshotted ?? { url: location.href, username: "", password: "" };
    open<SavePromptProps>("savePrompt", {
      props: { kind, data: resolved, form }
    }, isCurrent);
  });
}
export function hideSavePrompt(): void {
  overlayManager.close("savePrompt");
}

















export function showChangePasswordOverlay(
anchor?: HTMLElement | null,
bypassJustClosed = false)
: void {
  const capturedAnchor = anchor ?? getActiveAnchor();
  const isCurrent = beginAnchoredRequest("changePassword", capturedAnchor);
  open<{
    entries: Array<{id?: string;url?: string;username?: string;password?: string;}>;
    anchor: HTMLElement | null;
  }>("changePassword", { props: { entries: [], anchor: capturedAnchor }, bypassJustClosed }, isCurrent);
  void Promise.all([
  import("../../utils"),
  import("../../entries-cache")]
  ).then(([{ findMatchingEntries }, { getCachedEntries }]) => {
    if (!isCurrent()) return;
    getCachedEntries((entries) => {
      if (!isCurrent()) return;
      const matching = findMatchingEntries(entries ?? [], location.href);
      const simplified = matching.map((e) => ({
        id: e.id,
        url: e.url,
        username: e.username,
        password: e.password
      }));
      open<{
        entries: typeof simplified;
        anchor: HTMLElement | null;
      }>("changePassword", {
        props: { entries: simplified, anchor: capturedAnchor },



        bypassJustClosed: false
      }, isCurrent);
    });
  });
}














export function showCardOverlay(
_entries: unknown,
fieldType?: string | null,
anchor?: HTMLElement | null,
bypassJustClosed = false,
fieldRect?: {top: number;left: number;width: number;height: number;} | null)
: void {
  const capturedAnchor = anchor ?? getActiveAnchor();
  const isCurrent = beginAnchoredRequest("card", capturedAnchor);
  const position = fieldRect ?
  { precomputedRect: fieldRect, align: "below" as const } :
  undefined;
  open("card", {
    props: { entries: [], fieldType: fieldType ?? null, anchor: capturedAnchor },
    position,
    bypassJustClosed
  }, isCurrent);
  void import("../../entries-cache").then(({ getCachedEntries }) => {
    if (!isCurrent()) return;
    getCachedEntries((entries) => {
      if (!isCurrent()) return;
      const filtered = (entries ?? []).filter(
        (e: {folder?: string;}) =>
        (e.folder || "").toLowerCase() === "cartes" ||
        (e.folder || "").toLowerCase() === "cards"
      );
      open("card", {
        props: { entries: filtered, fieldType: fieldType ?? null, anchor: capturedAnchor },
        position,



        bypassJustClosed: false
      }, isCurrent);
    });
  });
}











export function showIdentityOverlay(
_entries: unknown,
anchor?: HTMLElement | null,
bypassJustClosed = false,
sourceFrameId?: number | null)
: void {
  const capturedAnchor = anchor ?? getActiveAnchor();
  const isCurrent = beginAnchoredRequest("identity", capturedAnchor);
  open("identity", {
    props: { entries: [], anchor: capturedAnchor, sourceFrameId: sourceFrameId ?? null },
    bypassJustClosed
  }, isCurrent);
  void import("../../entries-cache").then(({ getCachedEntries }) => {
    if (!isCurrent()) return;
    getCachedEntries((entries) => {
      if (!isCurrent()) return;
      const filtered = (entries ?? []).filter((e: {folder?: string;}) => {
        const f = (e.folder || "").toLowerCase();
        return (
          f === "identités" ||
          f === "identites" ||
          f === "identities" ||
          f === "identity");

      });
      open("identity", {
        props: { entries: filtered, anchor: capturedAnchor, sourceFrameId: sourceFrameId ?? null },



        bypassJustClosed: false
      }, isCurrent);
    });
  });
}




















export function showGenerateOverlay(
anchor?: HTMLElement | null,
opts?: {bypassJustClosed?: boolean;mode?: "anchored" | "centered";})
: void {
  open<{anchor: HTMLElement | null;mode: "anchored" | "centered";}>(
    "generate",
    {
      props: {
        anchor: anchor ?? null,
        mode: opts?.mode ?? "anchored"
      },
      bypassJustClosed: opts?.bypassJustClosed ?? false
    }
  );
}







































export type IframeFieldRect = {
  top: number;
  left: number;
  width: number;
  height: number;
};

export function showOverlay(
_entries: unknown,
pageUrl?: string,
sourceFrameId?: number | null,
anchor?: HTMLElement | null,
bypassJustClosed = false,
fieldRectInTopFrame?: IframeFieldRect | null,
confidence?: number,
forceOpenIfEmpty = false)
: OverlayDecision {








  const effectiveConfidence = typeof confidence === "number" && Number.isFinite(confidence) ? confidence : 0;
  // A deliberate picker gesture may bypass detection, never origin checks.
  const decision = bypassJustClosed ? "open" : decideOverlayAction(effectiveConfidence);
  if (decision === "suppress") {
    recordConfidenceSuppression(effectiveConfidence, "low");
    logger.debug(
      `[VK-DEBUG] showOverlay suppressed (confidence=${effectiveConfidence})`
    );
    return "suppress";
  }
  if (decision === "log_doubt") {
    recordConfidenceSuppression(effectiveConfidence, "medium");
    logger.debug(
      `[VK-DEBUG] showOverlay log_doubt (confidence=${effectiveConfidence})`
    );
    return "log_doubt";
  }

  const effectivePageUrl = pageUrl || (typeof window !== "undefined" ? window.location.href : "");
  const capturedAnchor = anchor ?? getActiveAnchor();
  const isCurrent = beginAnchoredRequest("login", capturedAnchor);



  void Promise.all([
  import("../../utils"),
  import("../../login-detect"),
  import("../../entries-cache")]
  ).then(([{ findMatchingEntries, scoreEntry }, _loginDetect, { getCachedEntries }]) => {
  if (!isCurrent()) return;
  getCachedEntries((entries) => {
    if (!isCurrent()) return;




      const matching = findMatchingEntries(entries ?? [], effectivePageUrl).sort(
        (a, b) => scoreEntry(b, effectivePageUrl) - scoreEntry(a, effectivePageUrl)
      );
      const simplified = matching
      .filter((e) =>
        String(e.username || "").trim().length > 0 ||
        String(e.name || "").trim().length > 0)
      .map((e) => ({
        id: e.id,
        url: e.url,
        username: e.username,
        password: e.password,
        name: e.name,
        fresh: e.fresh === true,
        lastUsedAt: e.lastUsedAt
      }));






      if (simplified.length === 0 && !bypassJustClosed && !forceOpenIfEmpty) {
        return;
      }
      open("login", {
        props: {
          entries: simplified,
          pageUrl: effectivePageUrl,
          anchor: capturedAnchor,
          sourceFrameId: sourceFrameId ?? null
        },
        bypassJustClosed,






        position: fieldRectInTopFrame ?
        { precomputedRect: fieldRectInTopFrame, align: "below" } :
        undefined
      }, isCurrent);
      if (typeof console !== "undefined") {
        const f = fieldRectInTopFrame;
        const fs = f ?
        `top=${f.top.toFixed(0)} left=${f.left.toFixed(0)} w=${f.width.toFixed(0)} h=${f.height.toFixed(0)}` :
        "null";
        logger.debug(
          `[VK-DEBUG] showOverlay matchCount=${simplified.length} anchor=${anchor ? (anchor as HTMLElement).tagName : "null"} fieldRect=${fs}`
        );
      }
    });
  });
  return "open";
}


// The fill flow closes the picker, which latches the anchor (30 s) and
// stamps justClosed. Only an explicit trusted user pointerdown on a site
// field (see autosave-observer noteUserFieldPointerDown) may lift those
// latches; our own synthetic events must never be able to.
export function clearLoginOverlayLatches(anchor: HTMLElement | null | undefined): void {
  overlayManager.clearAnchorDismissal(anchor);
  overlayManager.__resetJustClosed("login");
}

export const onLoginFieldInteraction = showOverlay;






export function showTotpOverlay(
_code: string,
_remainingSeconds: number,
_periodSeconds: number = 30,
_secret?: string,
targetField?: HTMLElement | null,
entryId?: string,
entries?: Array<{id: string;label: string;code: string;}>,
fieldRect?: {top: number;left: number;width: number;height: number;} | null,
sourceFrameId?: number | null)
: void {



  const simplified = entries ?? [
  { id: entryId ?? "current", label: "2FA", code: _code }];



  const currentIdx = 0;
  const current = simplified[currentIdx];
  open("totp", {
    props: {
      entries: simplified.map((e, i) => ({
        id: e.id,
        label: e.label,
        code: e.code,
        entryId: i === currentIdx ? entryId : e.id,
        remaining: i === currentIdx ? _remainingSeconds : undefined,
        period: i === currentIdx ? _periodSeconds : undefined,
        targetField: i === currentIdx ? targetField : undefined
      })),
      currentIndex: currentIdx,
      pageUrl: location.href,
      targetField: targetField ?? null,
      sourceFrameId: sourceFrameId ?? null
    },
    position: fieldRect ? { precomputedRect: fieldRect, align: "below" } : undefined
  });
}

export function hideTotpOverlay(): void {
  overlayManager.close("totp");
}

export function showNoTotpHint(): void {
  open("totpHint", { props: { pageUrl: location.href } });
}

export function hideNoTotpHint(): void {
  overlayManager.close("totpHint");
}






export { overlayManager };