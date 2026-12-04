









import { logger } from "@vaultkeepr/logger";
import { setHTML, escapeHtml } from "./utils";



import { computeMaxZIndex } from "./overlays-v2/core/zindex";

const OVERLAY_ID = "vk-conditional-passkey";



let _conditionalIsFr = false;
try {
  if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
    chrome.storage.local.get(["vaultkeeper_locale"], (res) => {
      _conditionalIsFr = !!res && res.vaultkeeper_locale === "fr";
    });
  } else if (typeof navigator !== "undefined") {
    _conditionalIsFr = (navigator.language || "en").toLowerCase().startsWith("fr");
  }
} catch {}

export interface ConditionalPasskeyInfo {
  credentialId: string;
  userName: string;
  userDisplayName?: string;
}

export interface ConditionalRequestData {
  requestId: string;
  origin: string;
  rpId: string;
  inputElement?: {
    id?: string;
    name?: string;
    rect: {
      top: number;
      left: number;
      width: number;
      height: number;
    };
  };
}

function sendToPage(type: string, data: Record<string, unknown>) {
  window.postMessage(
    {
      channel: "vk-webauthn",
      direction: "content-to-page",
      type,
      ...data
    },
    window.location.origin
  );
}

function sendBgMessage<T>(message: Record<string, unknown>): Promise<T | null> {
  return new Promise((resolve) => {
    if (!chrome.runtime?.id) {
      resolve(null);
      return;
    }
    chrome.runtime.sendMessage(message, (res) => {
      if (chrome.runtime.lastError) {
        resolve(null);
        return;
      }
      resolve(res || null);
    });
  });
}

function hideConditionalSelector() {
  const el = document.getElementById(OVERLAY_ID);
  if (el) el.remove();
}

function positionSelector(
el: HTMLElement,
rect: NonNullable<ConditionalRequestData["inputElement"]>["rect"])
{
  const scrollY = window.scrollY || 0;
  const scrollX = window.scrollX || 0;
  const top = rect.top + rect.height + scrollY + 4;
  let left = rect.left + scrollX;
  el.style.top = `${top}px`;
  el.style.left = `${left}px`;
  el.style.minWidth = `${Math.max(rect.width, 220)}px`;


  const viewportWidth = window.innerWidth;
  requestAnimationFrame(() => {
    const box = el.getBoundingClientRect();
    if (left + box.width > viewportWidth - 8) {
      left = Math.max(8, viewportWidth - box.width - 8);
      el.style.left = `${left + scrollX}px`;
    }
  });
}

function showConditionalSelector(
passkeys: ConditionalPasskeyInfo[],
data: ConditionalRequestData)
: Promise<ConditionalPasskeyInfo | null> {
  return new Promise((resolve) => {
    hideConditionalSelector();

    const container = document.createElement("div");
    container.id = OVERLAY_ID;
    container.setAttribute("role", "listbox");
    container.setAttribute("aria-label", "Passkeys");
    container.style.cssText =
    "position:absolute;z-index:" + computeMaxZIndex() + ";" +
    "background:linear-gradient(165deg,#241a1a 0%,#1a1212 55%,#1f1414 100%);" +
    "border:1px solid #3d2525;border-radius:12px;" +
    "box-shadow:0 12px 40px rgba(0,0,0,0.5);" +
    "padding:8px 0;font-family:-apple-system,BlinkMacSystemFont,\'Segoe UI\',Roboto,sans-serif;" +
    "display:flex;flex-direction:column;min-width:220px;";


    container.addEventListener("keydown", (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        hideConditionalSelector();
        resolve(null);
      }
    });

    const header = document.createElement("div");
    header.style.cssText =
    "padding:8px 14px;font-size:11px;font-weight:600;color:#9e8585;letter-spacing:0.03em;";
    header.textContent = _conditionalIsFr ? "Passkeys" : "Passkeys";
    container.appendChild(header);

    passkeys.forEach((pk) => {
      const row = document.createElement("button");
      row.type = "button";
      row.style.cssText =
      "background:none;border:none;border-top:1px solid #2a1a1a;" +
      "padding:10px 14px;text-align:left;cursor:pointer;" +
      "color:#f0e8e8;font-size:13px;display:flex;align-items:center;gap:8px;";
      row.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="8" r="4"/><path d="M4 21v-2a6 6 0 0 1 12 0v2"/></svg>` +
      `<span>${escapeHtml(pk.userDisplayName || pk.userName)}</span>`;
      row.addEventListener("mouseenter", () => {
        row.style.background = "#2a1a1a";
      });
      row.addEventListener("mouseleave", () => {
        row.style.background = "transparent";
      });
      row.addEventListener("click", () => {
        hideConditionalSelector();
        resolve(pk);
      });
      container.appendChild(row);
    });

    const native = document.createElement("button");
    native.type = "button";
    native.style.cssText =
    "background:none;border:none;border-top:1px solid #2a1a1a;" +
    "padding:10px 14px;text-align:left;cursor:pointer;" +
    "color:#9e8585;font-size:12px;";
    native.textContent = _conditionalIsFr ?
    "Utiliser les passkeys du navigateur" :
    "Use browser passkeys";
    native.addEventListener("mouseenter", () => {
      native.style.background = "#2a1a1a";
    });
    native.addEventListener("mouseleave", () => {
      native.style.background = "transparent";
    });
    native.addEventListener("click", () => {
      hideConditionalSelector();
      resolve(null);
    });
    container.appendChild(native);

    document.body.appendChild(container);

    if (data.inputElement) {
      positionSelector(container, data.inputElement.rect);
    } else {
      container.style.top = "16px";
      container.style.right = "16px";
      container.style.left = "auto";
    }


    const closeOnOutside = (e: MouseEvent) => {
      if (!container.contains(e.target as Node)) {
        hideConditionalSelector();
        resolve(null);
        document.removeEventListener("mousedown", closeOnOutside);
      }
    };
    document.addEventListener("mousedown", closeOnOutside);
    const closeOnEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        hideConditionalSelector();
        resolve(null);
        document.removeEventListener("keydown", closeOnEsc);
      }
    };
    document.addEventListener("keydown", closeOnEsc);
  });
}

async function getPasskeyAssertion(
requestId: string,
rpId: string,
credentialId: string,
origin: string)
{
  return sendBgMessage<{
    ok: boolean;
    credentialId?: string;
    authenticatorData?: string;
    clientDataJSON?: string;
    signature?: string;
    userHandle?: string;
    error?: string;
  }>({
    type: "PASSKEY_GET",
    rpId,
    credentialId,
    origin
  });
}




export async function handleConditionalGetRequest(
data: ConditionalRequestData)
: Promise<void> {
  const requestId = data.requestId;
  try {
    const available = await sendBgMessage<{
      ok: boolean;
      passkeys?: ConditionalPasskeyInfo[];
    }>({
      type: "PASSKEY_CHECK_AVAILABLE",
      rpId: data.rpId
    });

    if (!available?.ok || !available.passkeys?.length) {

      sendToPage("GET_RESPONSE", { requestId, useNative: true });
      return;
    }




    sendToPage("GET_RESPONSE", {
      requestId,
      extensionAvailable: true,
      count: available.passkeys.length
    });

    const chosen = await showConditionalSelector(available.passkeys, data);
    if (!chosen) {
      sendToPage("GET_RESPONSE", { requestId, useNative: true });
      return;
    }

    const result = await getPasskeyAssertion(
      requestId,
      data.rpId,
      chosen.credentialId,
      data.origin
    );

    if (!result?.ok) {
      sendToPage("GET_RESPONSE", { requestId, useNative: true });
      return;
    }

    sendToPage("GET_RESPONSE", {
      requestId,
      result: {
        credentialId: result.credentialId,
        authenticatorData: result.authenticatorData,
        clientDataJSON: result.clientDataJSON,
        signature: result.signature,
        userHandle: result.userHandle
      }
    });
  } catch (err) {
    logger.warn("[VK-webauthn-conditional] handleConditionalGetRequest error:", err);
    sendToPage("GET_RESPONSE", { requestId, useNative: true });
  }
}