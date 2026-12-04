import { safeSendMessage } from "./v3/messaging/context-guard";
import { pickIframeAnchor } from "./iframe-anchor-picker";

export interface LocatedIframe {
  element: HTMLIFrameElement;
  frameUrl: string | null;
}

export function locateIframeByUrl(frameUrl: string | null): LocatedIframe | null {
  const picked = pickIframeAnchor({
    iframes: Array.from(document.querySelectorAll("iframe")),
    frameUrl: frameUrl || undefined
  });
  return picked ? { element: picked, frameUrl: frameUrl || picked.src || null } : null;
}

function requestTargetedFill(sourceFrameId: number | null, message: Record<string, unknown>): Promise<boolean> {
  if (sourceFrameId == null || !Number.isInteger(sourceFrameId) || sourceFrameId <= 0) return Promise.resolve(false);
  return new Promise(resolve => {
    let settled = false;
    const finish = (success: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      resolve(success);
    };
    const timeout = setTimeout(() => finish(false), 3000);
    try {
      const sent = safeSendMessage({ ...message, sourceFrameId }, response => {
        finish(Boolean(response && typeof response === "object" && "success" in response && response.success === true));
      });
      if (!sent) finish(false);
    } catch {
      finish(false);
    }
  });
}

export function requestFillInIframe(
  sourceFrameId: number | null,
  username: string,
  password?: string,
  entryUrl?: string | null
): Promise<boolean> {
  return requestTargetedFill(sourceFrameId, { type: "FILL_LOGIN_FRAME", username, password, entryUrl });
}

export function requestFillIdentityInIframe(
  sourceFrameId: number | null,
  identity: Record<string, unknown>
): Promise<boolean> {
  return requestTargetedFill(sourceFrameId, { type: "FILL_IDENTITY_FRAME", identity });
}

export function requestFillTotpInIframe(sourceFrameId: number | null, code: string): Promise<boolean> {
  return requestTargetedFill(sourceFrameId, { type: "FILL_TOTP_FRAME", code });
}
