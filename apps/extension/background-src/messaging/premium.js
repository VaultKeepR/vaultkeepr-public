







import "../argon2-provider.js";
import { generatePasswordForAlias, getActivePremiumUntil, isPremiumUntilValue } from "../utils.js";
import { getApiOrigin } from "../vault-sync.js";
import { getStoredSecretKey, getCachedPasswordAsync } from "../storage.js";
import { formatProofMessage } from "../proof.js";
import { getHiddenWalletFromSecretKey } from "@vaultkeepr/core";
import { redactAddress } from "../redact.js";
import { logger } from "@vaultkeepr/logger";





export function registerPremiumHandlers(dispatch) {

  dispatch.set("CREATE_ALIAS_AND_ENTRY", (message, _sender, sendResponse) => {
    (async () => {
      try {
        const { pageUrl, siteName } = message.data;
        if (!pageUrl) {
          sendResponse({ ok: false, error: "URL manquante." });
          return;
        }

        const aliasPwd = await getCachedPasswordAsync();
        const aliasSecretKey = await getStoredSecretKey();
        if (!aliasSecretKey) {
          sendResponse({
            ok: false,
            error: "Deverrouillez l'extension pour creer un alias."
          });
          return;
        }
        const aliasHw = await getHiddenWalletFromSecretKey(aliasSecretKey);
        const walletAddress = aliasHw.address.toLowerCase();

        const r = await chrome.storage.local.get([
        "vaultKeeperAliasDestination"]
        );
        const realDestination = (r.vaultKeeperAliasDestination || "").
        trim().
        toLowerCase();





        const premiumUntil = await getActivePremiumUntil();
        const isPremium = isPremiumUntilValue(premiumUntil);
        if (!realDestination) {
          sendResponse({
            ok: false,
            error: "Configurez l'email de destination (Parametres > Alias)."
          });
          return;
        }
        if (!isPremium) {
          sendResponse({
            ok: false,
            error: "L'alias email necessite Premium."
          });
          return;
        }
        const origin = await getApiOrigin();
        let body;

        logger.debug(
          "[VK-bg] CREATE_ALIAS_AND_ENTRY",
          "| addr:",
          redactAddress(walletAddress)
        );
        const msg = formatProofMessage(walletAddress, "alias-entry", Date.now());
        const sig = await aliasHw.signMessage({ message: msg });
        body = {
          walletAddress,
          signature: sig,
          message: msg,
          realDestination,
          siteName: siteName || null
        };
        const res = await fetch(`${origin}/api/alias`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body)
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          const apiError = err && err.error || `Erreur ${res.status}`;
          logger.warn(
            "[VK-bg] CREATE_ALIAS_AND_ENTRY API error:",
            res.status,
            apiError
          );
          sendResponse({ ok: false, error: apiError });
          return;
        }
        const aliasData = await res.json();
        const aliasAddress = aliasData.address || null;
        if (!aliasAddress) {
          sendResponse({ ok: false, error: "Alias non cree." });
          return;
        }

        const pw = generatePasswordForAlias(20);
        sendResponse({ ok: true, alias: aliasAddress, password: pw });
      } catch (e) {
        logger.warn("[VK-bg] CREATE_ALIAS_AND_ENTRY error:", e);
        sendResponse({ ok: false, error: e && e.message || "Erreur" });
      }
    })();
    return true;
  });




  const aliasGroupHandler = (message, _sender, sendResponse) => {
    if (
    message.type === "LIST_ALIASES" ||
    message.type === "CREATE_ALIAS_FROM_PANEL" ||
    message.type === "TOGGLE_ALIAS_ACTIVE" ||
    message.type === "TOGGLE_MAIN_ALIAS_ACTIVE" ||
    message.type === "DELETE_ALIAS")
    {
      (async () => {
        try {

          const pwd = await getCachedPasswordAsync();
          const secretKey = await getStoredSecretKey();
          if (!secretKey) {
            sendResponse({
              ok: false,
              error: "Deverrouillez l'extension pour utiliser les alias."
            });
            return;
          }
          const hw = await getHiddenWalletFromSecretKey(secretKey);
          const walletAddress = hw.address.toLowerCase();

          const origin = await getApiOrigin();

          logger.debug(
            "[VK-bg]",
            message.type,
            "| addr:",
            redactAddress(walletAddress)
          );

          let url;
          let fetchInit;

          if (message.type === "LIST_ALIASES") {
            const walletParam = `wallet=${encodeURIComponent(walletAddress)}`;
            const msg = formatProofMessage(walletAddress, "alias-list", Date.now());
            const sig = await hw.signMessage({ message: msg });
            url = `${origin}/api/alias?${walletParam}&signature=${encodeURIComponent(sig)}&message=${encodeURIComponent(msg)}`;
            fetchInit = { method: "GET" };
          } else if (message.type === "CREATE_ALIAS_FROM_PANEL") {
            const { realDestination, siteName, licenseKey } = message.data || {};
            if (!realDestination || !realDestination.trim()) {
              sendResponse({
                ok: false,
                error: "Email de destination requis."
              });
              return;
            }
            const body = {
              walletAddress,
              realDestination: realDestination.trim().toLowerCase(),
              siteName: siteName?.trim() || null,
              ...(licenseKey ? { licenseKey } : {})
            };
            const msg = formatProofMessage(walletAddress, "alias-create", Date.now());
            const sig = await hw.signMessage({ message: msg });
            Object.assign(body, { signature: sig, message: msg });
            fetchInit = {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(body)
            };
            url = `${origin}/api/alias`;
          } else if (message.type === "TOGGLE_ALIAS_ACTIVE") {
            const { aliasId, active } = message.data || {};
            if (!aliasId) {
              sendResponse({ ok: false, error: "aliasId requis." });
              return;
            }
            const body = {
              walletAddress,
              active: !!active
            };
            const msg = formatProofMessage(walletAddress, "alias-toggle", Date.now());
            const sig = await hw.signMessage({ message: msg });
            Object.assign(body, { signature: sig, message: msg });
            fetchInit = {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(body)
            };
            url = `${origin}/api/alias/${encodeURIComponent(aliasId)}`;
          } else if (message.type === "TOGGLE_MAIN_ALIAS_ACTIVE") {
            const { active } = message.data || {};
            const body = {
              walletAddress,
              mainAliasActive: !!active
            };
            const msg = formatProofMessage(walletAddress, "alias-main", Date.now());
            const sig = await hw.signMessage({ message: msg });
            Object.assign(body, { signature: sig, message: msg });
            fetchInit = {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(body)
            };
            url = `${origin}/api/alias/main`;
          } else if (message.type === "DELETE_ALIAS") {
            const { aliasId } = message.data || {};
            if (!aliasId) {
              sendResponse({ ok: false, error: "aliasId requis." });
              return;
            }
            const walletParam = `wallet=${encodeURIComponent(walletAddress)}`;
            const msg = formatProofMessage(walletAddress, "alias-delete", Date.now());
            const sig = await hw.signMessage({ message: msg });
            url = `${origin}/api/alias/${encodeURIComponent(aliasId)}?${walletParam}&signature=${encodeURIComponent(sig)}&message=${encodeURIComponent(msg)}`;
            fetchInit = { method: "DELETE" };
          } else {
            sendResponse({ ok: false, error: "Action inconnue." });
            return;
          }

          const res = await fetch(url, fetchInit);
          const raw = await res.text();
          let data = null;
          try {
            data = raw ? JSON.parse(raw) : null;
          } catch (_) {
            data = null;
          }
          if (!res.ok) {
            const apiError =
            data && (data.error || data.detail) || `Erreur ${res.status}`;
            logger.warn(
              "[VK-bg]",
              message.type,
              "API error:",
              res.status,
              apiError
            );
            sendResponse({ ok: false, error: apiError });
            return;
          }
          sendResponse({ ok: true, data });
        } catch (e) {
          logger.warn("[VK-bg]", message.type, "error:", e?.message || e);
          sendResponse({ ok: false, error: e?.message || "Erreur" });
        }
      })();
      return true;
    }
  };
  dispatch.set("LIST_ALIASES", aliasGroupHandler);
  dispatch.set("CREATE_ALIAS_FROM_PANEL", aliasGroupHandler);
  dispatch.set("TOGGLE_ALIAS_ACTIVE", aliasGroupHandler);
  dispatch.set("TOGGLE_MAIN_ALIAS_ACTIVE", aliasGroupHandler);
  dispatch.set("DELETE_ALIAS", aliasGroupHandler);
}