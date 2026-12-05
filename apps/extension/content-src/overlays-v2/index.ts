













import { Fragment, createElement, lazy, Suspense, type ReactNode } from "react";
import { mountOverlays, unmountOverlays } from "./core/mount";
import { setActiveAnchor } from "./core/useAnchor";
import { getActiveLoginAnchor, onActiveLoginAnchorChange } from "../utils";
import type { OverlayKind, OverlaySlot } from "./core/types";
import { FloaterStackProvider } from "./core/useFloaterStack";
import { ToastOverlay } from "./overlays/toast";
import { LockedOverlay } from "./overlays/locked";
import { PhishingAlert } from "./overlays/phishing-alert";
import { PhishingBlock } from "./overlays/phishing-block";
import { TosConsent } from "./overlays/tos-banner";
import { SavePrompt } from "./overlays/save-prompt";
import { SignupOverlay } from "./overlays/signup";
import { ChangePasswordOverlay } from "./overlays/change-password";
import { CardOverlay } from "./overlays/card";
import { IdentityOverlay } from "./overlays/identity";
import { LoginOverlay } from "./overlays/login";
import { TotpOverlay, NoTotpHint } from "./overlays/totp";
import { PasskeyOverlay } from "./overlays/passkey";




const GeneratePasswordOverlay = lazy(() =>
import("./overlays/generate").then((m) => ({ default: m.GeneratePasswordOverlay }))
);
import {
  showAutosaveToast,
  showLockedOverlay,
  hideLockedOverlay,
  showPhishingAlert,
  hidePhishingAlert,
  dismissTosBanner,
  showSavePrompt,
  hideSavePrompt,
  showSignupOverlay,
  showChangePasswordOverlay,
  showCardOverlay,
  showIdentityOverlay,
  showGenerateOverlay,
  showOverlay,
  onLoginFieldInteraction,
  showTotpOverlay,
  hideTotpOverlay,
  showNoTotpHint,
  hideNoTotpHint } from
"./shims/legacy";

export { overlayManager } from "./core/OverlayManager";
export type {
  OverlayKind,
  OverlaySpec,
  OverlayOpenOptions,
  OverlayState,
  OverlayPosition,
  OverlaySlot } from
"./core/types";
export { useTimers } from "./core/useTimers";
export { usePosition } from "./core/usePosition";
export { useLocale } from "./core/useLocale";
export { useDismissable } from "./core/useDismissable";
export {
  useFloaterStack,
  floaterStackStyle,
  FloaterStackProvider } from
"./core/useFloaterStack";
export { useAnchor, getActiveAnchor, setActiveAnchor } from "./core/useAnchor";
export { useOverlayState } from "./core/useOverlayState";
export { Overlay, Floater } from "./core/Overlay";
export { Portal } from "./core/Portal";
export { mountOverlays, unmountOverlays };
export {
  showAutosaveToast,
  showLockedOverlay,
  hideLockedOverlay,
  showPhishingAlert,
  hidePhishingAlert,
  dismissTosBanner,
  showSavePrompt,
  hideSavePrompt,
  showSignupOverlay,
  showChangePasswordOverlay,
  showCardOverlay,
  showIdentityOverlay,
  showGenerateOverlay,
  showOverlay,
  onLoginFieldInteraction,
  showTotpOverlay,
  hideTotpOverlay,
  showNoTotpHint,
  hideNoTotpHint };


let _initialized = false;





export function initOverlays(): void {
  if (_initialized) return;
  _initialized = true;











  setActiveAnchor(getActiveLoginAnchor());
  onActiveLoginAnchorChange((el) => setActiveAnchor(el));
  mountOverlays((topmostBySlot) => renderOverlayTree(topmostBySlot));
}


export function destroyOverlays(): void {
  if (!_initialized) return;
  _initialized = false;
  unmountOverlays();
}














function renderOverlayTree(
topmostBySlot: Record<OverlaySlot, OverlayKind | null>)
: ReactNode {
  const cardNode = renderCardSlot(topmostBySlot.card);
  const bannerNode = renderBannerSlot(topmostBySlot.banner);
  const toastNode = renderToastSlot(topmostBySlot.toast);
  const blockNode = renderBlockSlot(topmostBySlot.block);
  return createElement(
    Fragment,
    null,
    blockNode,
    bannerNode,
    cardNode,
    createElement(
      FloaterStackProvider as unknown as React.ComponentType<{children: (s: unknown) => ReactNode;}>,
      { children: () => renderFloaterStack(topmostBySlot.floater, topmostBySlot.toast) }
    )
  );
}

function renderBlockSlot(kind: OverlayKind | null): ReactNode {




  switch (kind) {
    case "phishingBlock":
      return createElement(PhishingBlock, { key: "phishingBlock" });
    default:
      return null;
  }
}

function renderCardSlot(kind: OverlayKind | null): ReactNode {
  switch (kind) {
    case "login":
      return createElement(LoginOverlay, { key: "login" });
    case "signup":
      return createElement(SignupOverlay, { key: "signup" });
    case "changePassword":
      return createElement(ChangePasswordOverlay, { key: "changePassword" });
    case "card":
      return createElement(CardOverlay, { key: "card" });
    case "identity":
      return createElement(IdentityOverlay, { key: "identity" });
    case "generate":







      return createElement(
        Suspense,
        { key: "generate" },
        createElement(GeneratePasswordOverlay, { key: "generate" })
      );
    default:
      return null;
  }
}

function renderBannerSlot(kind: OverlayKind | null): ReactNode {
  switch (kind) {
    case "phishing":
      return createElement(PhishingAlert, { key: "phishing" });
    case "tos":
      return createElement(TosConsent, { key: "tos" });
    case "totpHint":
      return createElement(NoTotpHint, { key: "totpHint" });
    default:
      return null;
  }
}

function renderToastSlot(_kind: OverlayKind | null): ReactNode {


  return null;
}

function renderFloaterStack(
floaterKind: OverlayKind | null,
_toastKind: OverlayKind | null)
: ReactNode {


  const nodes: ReactNode[] = [];
  switch (floaterKind) {
    case "savePrompt":
      nodes.push(createElement(SavePrompt, { key: "savePrompt" }));
      break;
    case "locked":
      nodes.push(createElement(LockedOverlay, { key: "locked" }));
      break;
    case "totp":
      nodes.push(createElement(TotpOverlay, { key: "totp" }));
      break;
    case "passkey":
      nodes.push(createElement(PasskeyOverlay, { key: "passkey" }));
      break;
  }

  if (_toastKind === "toast") {
    nodes.push(createElement(ToastOverlay, { key: "toast" }));
  }
  if (nodes.length === 0) return null;
  return createElement(Fragment, null, ...nodes);
}