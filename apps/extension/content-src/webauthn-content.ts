









import { setHTML } from "./utils";




import { ensureIsolatedHost } from "./v3/custom-elements";
import { computeMaxZIndex } from "./overlays-v2/core/zindex";

import { logger } from "@vaultkeepr/logger";
import { handleConditionalGetRequest } from "./webauthn-conditional";
const CHANNEL = "vk-webauthn";


const PK = {
  saveTitle: "Save this passkey?",
  saveBody: "VaultKeepR can store this passkey for",
  saveBtn: "Save in VaultKeepR",
  nativeBtn: "Use browser instead",
  authTitle: "Sign in with a passkey",
  authBody: "Use your passkey for",
  authBtn: "Sign in with VaultKeepR",
  vaultLocked: "Vault locked — open extension"
};

function updatePKStrings(isFr: boolean) {
  PK.saveTitle = isFr ? "Enregistrer ce passkey ?" : "Save this passkey?";
  PK.saveBody = isFr ?
  "VaultKeepR peut stocker ce passkey pour" :
  "VaultKeepR can store this passkey for";
  PK.saveBtn = isFr ? "Enregistrer dans VaultKeepR" : "Save in VaultKeepR";
  PK.nativeBtn = isFr ? "Utiliser le navigateur" : "Use browser instead";
  PK.authTitle = isFr ? "Se connecter avec un passkey" : "Sign in with a passkey";
  PK.authBody = isFr ? "Utiliser votre passkey pour" : "Use your passkey for";
  PK.authBtn = isFr ? "Se connecter avec VaultKeepR" : "Sign in with VaultKeepR";
  PK.vaultLocked = isFr ? "Vault verrouill\u00e9 — ouvrez l'extension" : "Vault locked — open extension";


  const overlay = findPasskeyOverlay();
  if (overlay) {


    const primary = overlay.querySelector("#vk-pk-save");
    if (primary) {
      if (primary.textContent?.trim().includes("VaultKeepR")) {


      }
    }
  }
}


try {
  if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
    chrome.storage.local.get(["vaultkeeper_locale"], (res) => {
      const isFr = res && res.vaultkeeper_locale === "fr";
      updatePKStrings(isFr);
    });
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === "local" && changes["vaultkeeper_locale"]) {
        updatePKStrings(changes["vaultkeeper_locale"].newValue === "fr");
      }
    });
  } else {

    const lang = (typeof navigator !== "undefined" && navigator.language || "en").slice(0, 2);
    updatePKStrings(lang === "fr");
  }
} catch (e) {}



const OVERLAY_ID = "vk-passkey-overlay";



function mountPasskeyOverlay(el: HTMLElement): void {
  try {
    const isolated = ensureIsolatedHost();
    if (isolated && isolated.shadow) {
      isolated.shadow.appendChild(el);
      return;
    }
  } catch {}
  document.body.appendChild(el);
}



function setupPasskeyOverlayA11y(el: HTMLElement): void {
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-modal", "true");
  el.setAttribute("aria-label", "Passkey");
  el.addEventListener("keydown", (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      const native = el.querySelector<HTMLButtonElement>("#vk-pk-native");
      native?.click();
    }
  });
  const primary = el.querySelector<HTMLButtonElement>("#vk-pk-save");
  try {
    if (primary) primary.focus();
  } catch {}
}

function showPasskeyOverlay(opts: {
  title: string;
  body: string;
  rpName: string;
  userName: string;
  primaryLabel: string;
  secondaryLabel: string;
}): Promise<"vaultkeepr" | "native"> {
  return new Promise((resolve) => {

    removePasskeyOverlay();

    const el = document.createElement("div");
    el.id = OVERLAY_ID;
    // pointer-events:auto is REQUIRED: the isolated shadow host is
    // pointer-events:none (click passthrough by design) and pointer-events
    // inherits — without this every button in the overlay is click-dead.
    el.setAttribute("style", `
      position: fixed; inset: 0; z-index: ${computeMaxZIndex()};
      display: flex; align-items: center; justify-content: center;
      pointer-events: auto;
      background: rgba(10, 5, 5, 0.65); backdrop-filter: blur(6px);
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      animation: vk-pk-backdrop-in 0.25s ease-out both;
    `);

    setHTML(el, `
      <style>
        @keyframes vk-pk-backdrop-in {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes vk-pk-card-in {
          from { opacity: 0; transform: translateY(16px) scale(0.96); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
        #vk-pk-save:hover {
          box-shadow: 0 6px 24px rgba(196, 74, 74, 0.45) !important;
          transform: translateY(-1px) !important;
        }
        #vk-pk-save:active {
          transform: translateY(0) scale(0.99) !important;
        }
        #vk-pk-native:hover {
          background: rgba(42, 26, 26, 0.85) !important;
          color: #f0e6e6 !important;
        }
      </style>
      <div style="
        background: linear-gradient(165deg, #241a1a 0%, #1a1212 55%, #1f1414 100%);
        border: 1px solid #3d2525;
        border-radius: 12px; padding: 0; max-width: 340px; width: 90%;
        box-shadow:
          0 12px 40px rgba(0, 0, 0, 0.5),
          0 0 0 1px rgba(255, 255, 255, 0.04) inset,
          0 0 24px rgba(196, 74, 74, 0.06);
        color: #f0e8e8;
        overflow: hidden;
        animation: vk-pk-card-in 0.36s cubic-bezier(0, 0, 0.2, 1) both;
      ">
        <!-- Header -->
        <div style="
          padding: 10px 14px; display: flex; align-items: center; gap: 10px;
          border-bottom: 1px solid #3d2525;
          background: linear-gradient(180deg, rgba(42, 28, 28, 0.5) 0%, transparent 100%);
        ">
          <div style="
            width: 30px; height: 30px; border-radius: 8px;
            background: linear-gradient(145deg, #d44d4d 0%, #a83232 100%);
            display: flex; align-items: center; justify-content: center;
            flex-shrink: 0;
            box-shadow: 0 2px 14px rgba(196, 74, 74, 0.35);
          ">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
            </svg>
          </div>
          <div style="flex:1; min-width:0;">
            <div style="font-size:13px; font-weight:600; color:#f0e8e8; letter-spacing:0.02em;">${opts.title}</div>
            <div style="font-size:11px; color:#a08a8a; margin-top:1px;">${opts.body}</div>
          </div>
        </div>

        <!-- Site info -->
        <div style="padding: 10px 14px;">
          <div style="
            background: rgba(42, 26, 26, 0.5); border-radius: 8px;
            padding: 10px 12px;
            border: 1px solid rgba(61, 37, 37, 0.6);
            display: flex; align-items: center; gap: 10px;
          ">
            <div style="
              width: 28px; height: 28px; border-radius: 7px;
              background: linear-gradient(145deg, #d44d4d 0%, #a83232 100%);
              display: flex; align-items: center; justify-content: center;
              flex-shrink: 0;
              box-shadow: 0 2px 10px rgba(196, 74, 74, 0.25);
            ">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round">
                <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/>
                <path d="M7 11V7a5 5 0 0110 0v4"/>
              </svg>
            </div>
            <div style="min-width:0; flex:1;">
              <div style="font-size:13px; font-weight:600; color:#f5eeee; line-height:1.25;">${opts.rpName}</div>
              <div style="font-size:11px; color:#a08a8a; margin-top:2px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${opts.userName}</div>
            </div>
          </div>

          <!-- Buttons -->
          <div style="margin-top:12px; display:flex; flex-direction:column; gap:6px;">
            <button id="vk-pk-save" type="button" style="
              background: linear-gradient(145deg, #d44d4d 0%, #a83232 100%);
              color: white; border: none; border-radius: 8px;
              padding: 10px 14px; font-size: 12px; font-weight: 600;
              cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 8px;
              box-shadow: 0 2px 14px rgba(196, 74, 74, 0.3);
              transition: transform 0.18s ease, box-shadow 0.2s ease;
            ">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
              </svg>
              ${opts.primaryLabel}
            </button>
            <button id="vk-pk-native" type="button" style="
              background: transparent; color: #9e8585;
              border: 1px solid #3d2525; border-radius: 8px;
              padding: 8px 14px; font-size: 11px; font-weight: 500;
              cursor: pointer;
              transition: background 0.2s ease, color 0.2s ease;
            ">
              ${opts.secondaryLabel}
            </button>
          </div>
        </div>
      </div>
    `);

    mountPasskeyOverlay(el);
    setupPasskeyOverlayA11y(el);

    const cleanup = (result: "vaultkeepr" | "native") => {
      el.style.animation = "vk-pk-backdrop-in 0.2s ease-in reverse both";
      setTimeout(() => {el.remove();resolve(result);}, 180);
    };

    el.querySelector("#vk-pk-save")?.addEventListener("click", () => cleanup("vaultkeepr"));
    el.querySelector("#vk-pk-native")?.addEventListener("click", () => cleanup("native"));

    el.addEventListener("click", (e) => {
      if (e.target === el) cleanup("native");
    });
  });
}



function findPasskeyOverlay(): HTMLElement | null {
  const light = document.getElementById(OVERLAY_ID);
  if (light) return light;
  try {
    const isolated = ensureIsolatedHost();
    if (isolated && isolated.shadow) {
      return isolated.shadow.querySelector(`#${OVERLAY_ID}`) as HTMLElement | null;
    }
  } catch {}
  return null;
}

function removePasskeyOverlay(): void {
  findPasskeyOverlay()?.remove();
}


function showPasskeySelector(passkeys: Array<{credentialId: string;userName: string;userDisplayName: string;}>, rpId: string): Promise<{credentialId: string;userName: string;userDisplayName: string;} | null> {
  return new Promise((resolve) => {
    removePasskeyOverlay();

    const isFr = PK.authTitle.includes("connecter");
    const el = document.createElement("div");
    el.id = OVERLAY_ID;
    // Same rule as showPasskeyOverlay: host is pointer-events:none.
    el.setAttribute("style", `
      position: fixed; inset: 0; z-index: ${computeMaxZIndex()};
      display: flex; align-items: center; justify-content: center;
      pointer-events: auto;
      background: rgba(10, 5, 5, 0.65); backdrop-filter: blur(6px);
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      animation: vk-pk-backdrop-in 0.25s ease-out both;
    `);

    const listHtml = passkeys.map((pk, i) => `
      <button data-vk-pk-idx="${i}" type="button" style="
        display:flex;align-items:center;gap:10px;width:100%;padding:10px 12px;
        background:rgba(42,26,26,0.5);border:1px solid rgba(61,37,37,0.6);border-radius:8px;
        cursor:pointer;text-align:left;color:#f0e8e8;
        transition:background 0.2s ease,transform 0.15s ease;
      " onmouseover="this.style.background='rgba(42,26,26,0.85)';this.style.transform='translateX(3px)'" onmouseout="this.style.background='rgba(42,26,26,0.5)';this.style.transform=''">
        <div style="width:28px;height:28px;border-radius:7px;background:linear-gradient(145deg,#d44d4d,#a83232);display:flex;align-items:center;justify-content:center;flex-shrink:0;box-shadow:0 2px 10px rgba(196,74,74,0.25);">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
        </div>
        <div style="min-width:0;flex:1;">
          <div style="font-size:13px;font-weight:600;color:#f5eeee;line-height:1.25;">${pk.userDisplayName || pk.userName}</div>
          ${pk.userDisplayName && pk.userName !== pk.userDisplayName ? `<div style="font-size:11px;color:#a08a8a;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${pk.userName}</div>` : ""}
        </div>
      </button>
    `).join("");

    setHTML(el, `
      <style>
        @keyframes vk-pk-backdrop-in { from { opacity: 0; } to { opacity: 1; } }
        @keyframes vk-pk-card-in { from { opacity: 0; transform: translateY(16px) scale(0.96); } to { opacity: 1; transform: translateY(0) scale(1); } }
      </style>
      <div style="
        background:linear-gradient(165deg,#241a1a 0%,#1a1212 55%,#1f1414 100%);
        border:1px solid #3d2525;border-radius:12px;padding:0;max-width:340px;width:90%;
        box-shadow:0 12px 40px rgba(0,0,0,0.5),0 0 0 1px rgba(255,255,255,0.04) inset;
        color:#f0e8e8;overflow:hidden;
        animation:vk-pk-card-in 0.36s cubic-bezier(0,0,0.2,1) both;
      ">
        <div style="padding:10px 14px;display:flex;align-items:center;gap:10px;border-bottom:1px solid #3d2525;background:linear-gradient(180deg,rgba(42,28,28,0.5) 0%,transparent 100%);">
          <div style="width:30px;height:30px;border-radius:8px;background:linear-gradient(145deg,#d44d4d,#a83232);display:flex;align-items:center;justify-content:center;flex-shrink:0;box-shadow:0 2px 14px rgba(196,74,74,0.35);">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
          </div>
          <div style="flex:1;min-width:0;">
            <div style="font-size:13px;font-weight:600;color:#f0e8e8;letter-spacing:0.02em;">${PK.authTitle}</div>
            <div style="font-size:11px;color:#a08a8a;margin-top:1px;">${rpId} (${passkeys.length})</div>
          </div>
        </div>
        <div style="padding:8px 14px;display:flex;flex-direction:column;gap:6px;max-height:220px;overflow-y:auto;">
          ${listHtml}
        </div>
        <div style="padding:8px 14px;border-top:1px solid #3d2525;">
          <button id="vk-pk-native" type="button" style="
            width:100%;background:transparent;color:#9e8585;border:1px solid #3d2525;border-radius:8px;
            padding:8px 14px;font-size:11px;font-weight:500;cursor:pointer;
            transition:background 0.2s ease,color 0.2s ease;
          " onmouseover="this.style.background='rgba(42,26,26,0.85)';this.style.color='#f0e6e6'" onmouseout="this.style.background='transparent';this.style.color='#9e8585'">
            ${PK.nativeBtn}
          </button>
        </div>
      </div>
    `);

    mountPasskeyOverlay(el);
    setupPasskeyOverlayA11y(el);

    const cleanup = (result: {credentialId: string;userName: string;userDisplayName: string;} | null) => {
      el.style.animation = "vk-pk-backdrop-in 0.2s ease-in reverse both";
      setTimeout(() => {el.remove();resolve(result);}, 180);
    };


    el.querySelectorAll("[data-vk-pk-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = parseInt((btn as HTMLElement).dataset.vkPkIdx || "0", 10);
        cleanup(passkeys[idx] || null);
      });
    });

    el.querySelector("#vk-pk-native")?.addEventListener("click", () => cleanup(null));
    el.addEventListener("click", (e) => {
      if (e.target === el) cleanup(null);
    });
  });
}




export function setupWebAuthnBridge(): void {
  logger.debug("[VK-webauthn] Bridge initialized in ISOLATED world");
  window.addEventListener("message", (event) => {
    if (event.source !== window) return;
    if (event.origin !== window.location.origin) return;
    if (!event.data || event.data.channel !== CHANNEL) return;
    if (event.data.direction !== "page-to-content") return;

    const { type, data } = event.data;
    logger.debug(`[VK-webauthn] Received ${type} from page script`);

    if (type === "CREATE_REQUEST") {
      handleCreateRequest(data);
    } else if (type === "GET_REQUEST") {




      if (data?.options?.mediation === "conditional") {
        handleConditionalGetRequest(data);
      } else {
        handleGetRequest(data);
      }
    }
  });
}







function isRpIdAllowedForOrigin(rpId: string, hostname: string): boolean {
  try {
    const rp = (rpId || "").toLowerCase().replace(/^www\./, "");
    const host = (hostname || "").toLowerCase().replace(/^www\./, "");
    if (!rp || !host) return false;
    return host === rp || host.endsWith("." + rp);
  } catch {
    return false;
  }
}




async function handleCreateRequest(data: {
  requestId: number;
  options: {
    rp: {id?: string;name?: string;};
    user: {id: string;name: string;displayName: string;};
    challenge: string;
    pubKeyCredParams: {alg: number;type: string;}[];
    attestation?: string;
    excludeCredentials?: {id: string;type: string;transports?: string[];}[];
  };
  origin: string;
  rpId: string;
}): Promise<void> {
  try {



    if (!isRpIdAllowedForOrigin(data.rpId, window.location.hostname)) {
      logger.warn("[VK-webauthn] rpId not allowed for origin, falling back to native");
      sendToPage("CREATE_RESPONSE", { requestId: data.requestId, useNative: true });
      return;
    }

    const vaultStatus = await sendBgMessage<{entries: unknown[];locked: boolean;}>({
      type: "GET_VAULT_ENTRIES"
    });

    if (!vaultStatus || vaultStatus.locked) {
      logger.debug("[VK-webauthn] Vault locked, falling back to native");
      sendToPage("CREATE_RESPONSE", { requestId: data.requestId, useNative: true });
      return;
    }


    const rpName = data.options.rp?.name || data.rpId;
    const userName = data.options.user.displayName || data.options.user.name;

    const choice = await showPasskeyOverlay({
      title: PK.saveTitle,
      body: PK.saveBody,
      rpName,
      userName,
      primaryLabel: PK.saveBtn,
      secondaryLabel: PK.nativeBtn
    });

    if (choice === "native") {
      logger.debug("[VK-webauthn] User chose native browser flow");
      sendToPage("CREATE_RESPONSE", { requestId: data.requestId, useNative: true });
      return;
    }

    logger.debug("[VK-webauthn] User chose VaultKeepR — creating passkey");


    const result = await sendBgMessage<{
      ok: boolean;
      credentialId?: string;
      attestationObject?: string;
      clientDataJSON?: string;
      publicKey?: string;
      publicKeySpki?: string;
      authenticatorData?: string;
      transports?: string[];
      error?: string;
    }>({
      type: "PASSKEY_CREATE",
      rpId: data.rpId,
      rpName: data.options.rp?.name || data.rpId,
      userId: data.options.user.id,
      userName: data.options.user.name,
      userDisplayName: data.options.user.displayName,
      challenge: data.options.challenge,
      origin: data.origin,


      excludeCredentials: data.options.excludeCredentials
    });

    if (!result?.ok || !result.credentialId) {
      sendToPage("CREATE_RESPONSE", { requestId: data.requestId, useNative: true });
      return;
    }


    sendToPage("CREATE_RESPONSE", {
      requestId: data.requestId,
      result: {
        credentialId: result.credentialId,
        attestationObject: result.attestationObject,
        clientDataJSON: result.clientDataJSON,
        publicKey: result.publicKey,
        publicKeySpki: result.publicKeySpki,
        authenticatorData: result.authenticatorData,
        transports: result.transports || ["internal"]
      }
    });
  } catch (err) {
    logger.warn("[VK-webauthn] handleCreateRequest error:", err);
    removePasskeyOverlay();
    sendToPage("CREATE_RESPONSE", { requestId: data.requestId, useNative: true });
  }
}




async function handleGetRequest(data: {
  requestId: number;
  options: {
    challenge: string;
    rpId: string;
    allowCredentials?: {id: string;type: string;}[];
    userVerification?: string;
    mediation?: string;
  };
  origin: string;
  rpId: string;
}): Promise<void> {
  try {



    if (!isRpIdAllowedForOrigin(data.rpId, window.location.hostname)) {
      logger.warn("[VK-webauthn] rpId not allowed for origin, falling back to native");
      sendToPage("GET_RESPONSE", { requestId: data.requestId, useNative: true });
      return;
    }

    const available = await sendBgMessage<{
      ok: boolean;
      passkeys?: Array<{
        credentialId: string;
        userName: string;
        userDisplayName: string;
      }>;
    }>({
      type: "PASSKEY_CHECK_AVAILABLE",
      rpId: data.rpId,
      allowCredentials: data.options.allowCredentials
    });

    if (!available?.ok || !available.passkeys?.length) {

      sendToPage("GET_RESPONSE", { requestId: data.requestId, useNative: true });
      return;
    }


    let selectedPasskey: {credentialId: string;userName: string;userDisplayName: string;};

    if (available.passkeys.length > 1) {
      const chosen = await showPasskeySelector(available.passkeys, data.rpId);
      if (!chosen) {
        sendToPage("GET_RESPONSE", { requestId: data.requestId, useNative: true });
        return;
      }
      selectedPasskey = chosen;
    } else {
      selectedPasskey = available.passkeys[0];

      const choice = await showPasskeyOverlay({
        title: PK.authTitle,
        body: PK.authBody,
        rpName: data.rpId,
        userName: selectedPasskey.userDisplayName || selectedPasskey.userName,
        primaryLabel: PK.authBtn,
        secondaryLabel: PK.nativeBtn
      });

      if (choice === "native") {
        sendToPage("GET_RESPONSE", { requestId: data.requestId, useNative: true });
        return;
      }
    }


    const result = await sendBgMessage<{
      ok: boolean;
      credentialId?: string;
      authenticatorData?: string;
      clientDataJSON?: string;
      signature?: string;
      userHandle?: string;
      error?: string;
    }>({
      type: "PASSKEY_GET",
      rpId: data.rpId,
      credentialId: selectedPasskey.credentialId,
      challenge: data.options.challenge,
      origin: data.origin,


      allowCredentials: data.options.allowCredentials,


      userVerification: data.options.userVerification
    });

    if (!result?.ok || !result.credentialId) {
      sendToPage("GET_RESPONSE", { requestId: data.requestId, useNative: true });
      return;
    }

    sendToPage("GET_RESPONSE", {
      requestId: data.requestId,
      result: {
        credentialId: result.credentialId,
        authenticatorData: result.authenticatorData,
        clientDataJSON: result.clientDataJSON,
        signature: result.signature,
        userHandle: result.userHandle
      }
    });
  } catch (err) {
    logger.warn("[VK-webauthn] handleGetRequest error:", err);
    removePasskeyOverlay();
    sendToPage("GET_RESPONSE", { requestId: data.requestId, useNative: true });
  }
}



function sendToPage(type: string, data: Record<string, unknown>): void {

  window.postMessage({
    channel: CHANNEL,
    direction: "content-to-page",
    type,
    ...data
  }, window.location.origin);
}

function sendBgMessage<T>(message: Record<string, unknown>): Promise<T | null> {
  return new Promise((resolve) => {
    try {
      chrome.runtime.sendMessage(message, (response: T) => {
        if (chrome.runtime.lastError) {
          resolve(null);
          return;
        }
        resolve(response);
      });
    } catch {
      resolve(null);
    }
  });
}