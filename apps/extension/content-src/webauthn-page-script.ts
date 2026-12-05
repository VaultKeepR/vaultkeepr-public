import { logger } from "@vaultkeepr/logger";










(function () {
  "use strict";


  const w = window as unknown as Record<string, unknown>;
  if (w.__vaultKeeprWebAuthnInjected) return;
  w.__vaultKeeprWebAuthnInjected = true;

  const WEB_VAULT_HOSTS = new Set([
    "app.vaultkeepr.xyz",
    "vault.vaultkeepr.xyz",
    "localhost",
    "127.0.0.1"
  ]);
  let currentHost = "";
  try {
    currentHost = (window.location.hostname || "").toLowerCase().replace(/^www\./, "");
  } catch {}
  if (WEB_VAULT_HOSTS.has(currentHost)) {
    logger.debug("[VaultKeepR] Web vault origin detected — native WebAuthn passthrough");
    return;
  }







  const CHANNEL = "vk-webauthn";



  function bufferToBase64Url(buffer: ArrayBuffer | ArrayBufferView): string {
    const bytes = buffer instanceof ArrayBuffer ?
    new Uint8Array(buffer) :
    new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
    let binary = "";
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  }

  function base64UrlToBuffer(str: string): ArrayBuffer {
    const base64 = str.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - base64.length % 4) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes.buffer;
  }



  function serializeCreateOptions(options: CredentialCreationOptions) {
    const pk = options.publicKey;
    if (!pk) return null;

    return {
      rp: { id: pk.rp?.id, name: pk.rp?.name },
      user: {
        id: bufferToBase64Url(pk.user.id),
        name: pk.user.name,
        displayName: pk.user.displayName
      },
      challenge: bufferToBase64Url(pk.challenge),
      pubKeyCredParams: pk.pubKeyCredParams,
      excludeCredentials: (pk.excludeCredentials || []).map((c) => ({
        id: bufferToBase64Url(c.id),
        type: c.type,
        transports: c.transports
      })),
      authenticatorSelection: pk.authenticatorSelection,
      attestation: pk.attestation || "none",
      timeout: pk.timeout
    };
  }

  function serializeGetOptions(options: CredentialRequestOptions) {
    const pk = options.publicKey;
    if (!pk) return null;

    return {
      challenge: bufferToBase64Url(pk.challenge),
      rpId: pk.rpId || location.hostname,
      allowCredentials: (pk.allowCredentials || []).map((c) => ({
        id: bufferToBase64Url(c.id),
        type: c.type,
        transports: c.transports
      })),
      userVerification: pk.userVerification,
      timeout: pk.timeout,
      mediation: options.mediation
    };
  }

  function sendToContentScript(type: string, data: unknown) {
    window.postMessage({
      channel: CHANNEL,
      direction: "page-to-content",
      type,
      data

    }, window.location.origin);
  }

  // Login detection: the page's own fetch/XHR are INVISIBLE from the
  // ISOLATED content world, so the auth-like POST hook must live HERE
  // (MAIN world). Signals AUTH_LIKE_LOGIN to the content script.
  const isAuthLikeUrl = (u: string) => {
    const s = (u || "").toLowerCase();
    return (
      /login|signin|sign-in|auth|session|token|password|credential|authenticate|connexion|signup|register/i.test(s) &&
      !/\.(png|jpg|jpeg|gif|svg|css|woff|woff2|ttf|eot|ico|webp|mp4|webm|js|json)$/i.test(s)
    );
  };
  const origFetch = typeof window.fetch === "function" ? window.fetch.bind(window) : null;
  if (origFetch) window.fetch = async (input, init) => {
    let url = "";
    try {
      url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    } catch (_) {}
    const method = ((init && init.method) || "GET").toUpperCase();
    const res = await origFetch(input, init);
    try {
      if (method === "POST" && isAuthLikeUrl(url) && res.ok) {
        sendToContentScript("AUTH_LIKE_LOGIN", { url });
      }
    } catch (_) {}
    return res;
  };
  interface VkXhr extends XMLHttpRequest { __vkMethod?: string; __vkUrl?: string; }
  type XhrOpenArgs = [async?: boolean, username?: string | null, password?: string | null];
  const origXhrOpen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (this: VkXhr, method: string, url: string, ...rest: XhrOpenArgs) {
    try { this.__vkMethod = method; this.__vkUrl = url; } catch (_) {}
    return origXhrOpen.apply(this, [method, url, ...rest] as unknown as Parameters<typeof origXhrOpen>);
  };
  const origXhrSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.send = function (this: VkXhr, ...args: unknown[]) {
    this.addEventListener("load", () => {
      try {
        const method = (this.__vkMethod || "GET").toUpperCase();
        const url = this.__vkUrl || "";
        if (method === "POST" && isAuthLikeUrl(url) && this.status >= 200 && this.status < 300) {
          sendToContentScript("AUTH_LIKE_LOGIN", { url });
        }
      } catch (_) {}
    });
    return origXhrSend.apply(this, args as unknown as Parameters<typeof origXhrSend>);
  };



  // HTTP documents may not expose Credential Management/WebAuthn. Keep the
  // passive login hooks above, but do not install an unavailable capability.
  if (!navigator.credentials || typeof navigator.credentials.create !== "function" || typeof navigator.credentials.get !== "function") return;
  const originalCreate = navigator.credentials.create.bind(navigator.credentials);
  const originalGet = navigator.credentials.get.bind(navigator.credentials);

  navigator.credentials.create = async function (options) {

    if (!options?.publicKey) {
      return originalCreate.call(navigator.credentials, options);
    }

    const serialized = serializeCreateOptions(options);
    if (!serialized) {
      return originalCreate.call(navigator.credentials, options);
    }


    const supportsES256 = (serialized.pubKeyCredParams || []).some((p) => p.alg === -7);
    if (!supportsES256) {
      return originalCreate.call(navigator.credentials, options);
    }

    logger.debug("[VaultKeepR] Intercepted WebAuthn CREATE for", serialized.rp?.id || location.hostname);


    let requestId = crypto.randomUUID();

    return new Promise((resolve, reject) => {
      let settled = false;

      const onResponse = (event: MessageEvent) => {
        if (event.source !== window) return;
        if (!event.data || event.data.channel !== CHANNEL) return;



        if (event.data.direction !== "content-to-page") return;
        if (event.data.type !== "CREATE_RESPONSE") return;
        if (event.data.requestId !== undefined && String(event.data.requestId) !== String(requestId)) return;


        if (settled) return;
        settled = true;
        window.removeEventListener("message", onResponse);

        if (event.data.useNative) {
          logger.debug("[VaultKeepR] Delegating to native browser flow");
          originalCreate.call(navigator.credentials, options).then(resolve).catch(reject);
          return;
        }

        if (event.data.error) {
          reject(new DOMException(event.data.error, "NotAllowedError"));
          return;
        }

        if (event.data.result) {
          const r = event.data.result;
          logger.debug("[VaultKeepR] Received passkey from VaultKeepR, constructing credential");


          const credential = {
            id: r.credentialId,
            rawId: base64UrlToBuffer(r.credentialId),
            type: "public-key",
            response: {
              attestationObject: base64UrlToBuffer(r.attestationObject),
              clientDataJSON: base64UrlToBuffer(r.clientDataJSON),
              getTransports: () => r.transports || ["internal"],
              getPublicKey: () => r.publicKeySpki ? base64UrlToBuffer(r.publicKeySpki) : null,
              getPublicKeyAlgorithm: () => -7,
              getAuthenticatorData: () => r.authenticatorData ? base64UrlToBuffer(r.authenticatorData) : null
            },
            authenticatorAttachment: "platform",
            getClientExtensionResults: () => ({})
          };


          try {
            Object.setPrototypeOf(credential, PublicKeyCredential.prototype);
          } catch {}
          resolve(credential);
        }
      };
      window.addEventListener("message", onResponse);


      sendToContentScript("CREATE_REQUEST", {
        requestId,
        options: serialized,
        origin: location.origin,
        rpId: serialized.rp?.id || location.hostname
      });


      setTimeout(() => {
        if (!settled) {
          logger.debug("[VaultKeepR] CREATE timeout — falling back to native");
          settled = true;
          window.removeEventListener("message", onResponse);
          originalCreate.call(navigator.credentials, options).then(resolve).catch(reject);
        }
      }, 30000);
    });
  };



  navigator.credentials.get = async function (options) {

    if (!options?.publicKey) {
      return originalGet.call(navigator.credentials, options);
    }

    const serialized = serializeGetOptions(options);
    if (!serialized) {
      return originalGet.call(navigator.credentials, options);
    }

    logger.debug("[VaultKeepR] Intercepted WebAuthn GET for", serialized.rpId || location.hostname);


    let requestId = crypto.randomUUID();






    const isConditional = serialized.mediation === "conditional";

    return new Promise((resolve, reject) => {
      let settled = false;
      let timer: ReturnType<typeof setTimeout> | 0 = 0;

      const settleResolve = (v: Credential | null) => {
        if (settled) return;
        settled = true;
        window.removeEventListener("message", onResponse);
        if (timer) clearTimeout(timer);
        resolve(v);
      };
      const settleReject = (e: unknown) => {
        if (settled) return;
        settled = true;
        window.removeEventListener("message", onResponse);
        if (timer) clearTimeout(timer);
        reject(e);
      };

      const onResponse = (event: MessageEvent) => {
        if (event.source !== window) return;
        if (!event.data || event.data.channel !== CHANNEL) return;

        if (event.data.direction !== "content-to-page") return;
        if (event.data.type !== "GET_RESPONSE") return;
        if (event.data.requestId !== undefined && String(event.data.requestId) !== String(requestId)) return;

        if (event.data.useNative && !isConditional) {
          logger.debug("[VaultKeepR] Delegating to native browser flow");
          originalGet.call(navigator.credentials, options).then(settleResolve, settleReject);
          return;
        }
        if (event.data.useNative && isConditional) {

          return;
        }

        if (event.data.error) {
          settleReject(new DOMException(event.data.error, "NotAllowedError"));
          return;
        }

        if (event.data.result) {
          const r = event.data.result;
          logger.debug("[VaultKeepR] Received assertion from VaultKeepR");
          const credential = {
            id: r.credentialId,
            rawId: base64UrlToBuffer(r.credentialId),
            type: "public-key",
            response: {
              authenticatorData: base64UrlToBuffer(r.authenticatorData),
              clientDataJSON: base64UrlToBuffer(r.clientDataJSON),
              signature: base64UrlToBuffer(r.signature),
              userHandle: r.userHandle ? base64UrlToBuffer(r.userHandle) : null
            },
            authenticatorAttachment: "platform",
            getClientExtensionResults: () => ({})
          };


          try {
            Object.setPrototypeOf(credential, PublicKeyCredential.prototype);
          } catch {}
          settleResolve(credential);
        }
      };
      window.addEventListener("message", onResponse);


      sendToContentScript("GET_REQUEST", {
        requestId,
        options: serialized,
        origin: location.origin,
        rpId: serialized.rpId || location.hostname
      });



      if (isConditional) {
        originalGet.call(navigator.credentials, options).then(settleResolve, settleReject);
      }



      if (!isConditional) {
        timer = setTimeout(() => {
          if (!settled) {
            logger.debug("[VaultKeepR] GET timeout — falling back to native");
            originalGet.call(navigator.credentials, options).then(settleResolve, settleReject);
          }
        }, 30000);
      }
    });
  };


  logger.debug("[VaultKeepR] Passkey provider active");
})();