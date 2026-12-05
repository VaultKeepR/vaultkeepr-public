








import { getStoredSecretKey, getCachedPasswordAsync } from "../storage.js";
import { getApiOrigin } from "../vault-sync.js";
import {
  initIdentityFromPassword,
  getIdentitySmartAccount } from
"@vaultkeepr/smart-account";
import { logger } from "@vaultkeepr/logger";





export function registerLegacyHandlers(dispatch) {

  dispatch.set("LEGACY_REGISTER", (message, _sender, sendResponse) => {
    (async () => {
      try {
        const { delayDays, graceDays, beneficiaryAddresses, envelopeCid } =
        message;

        const pwd = await getCachedPasswordAsync();
        if (!pwd) {
          sendResponse({ ok: false, error: "Vault verrouille." });
          return;
        }

        const secretKey = await getStoredSecretKey();
        await initIdentityFromPassword(pwd, secretKey);
        const sa = getIdentitySmartAccount();
        if (!sa) {
          sendResponse({ ok: false, error: "Smart Account non initialise." });
          return;
        }
        if (sa.address) {
          chrome.storage.session.set({ vaultKeeperSAAddress: sa.address });
          chrome.storage.local.set({ vaultKeeperSAAddress: sa.address });
        }

        const origin = await getApiOrigin();
        const contractAddress =
        process.env.LEGACY_CONTRACT_ADDRESS ||
        process.env.NEXT_PUBLIC_LEGACY_CONTRACT_ADDRESS ||
        null;
        if (!contractAddress) {
          sendResponse({ ok: false, error: "Contrat Legacy non configure." });
          return;
        }

        const delaySeconds = (delayDays || 90) * 86400;
        const gracePeriodSeconds = (graceDays || 7) * 86400;
        const beneficiaries = Array.isArray(beneficiaryAddresses) ?
        beneficiaryAddresses :
        [];
        const cid = envelopeCid || "";

        const validateRes = await fetch(`${origin}/api/legacy/activate`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ownerAddress: sa.account?.address || sa.address,
            delayDays: delayDays || 90,
            graceDays: graceDays || 7,
            beneficiaryAddresses: beneficiaries,
            envelopeCid: cid
          })
        });
        if (!validateRes.ok) {
          const err = await validateRes.json().catch(() => ({}));
          sendResponse({
            ok: false,
            error: err.error || "Validation echouee."
          });
          return;
        }

        const statusRes = await fetch(
          `${origin}/api/legacy/status?owner=${sa.account?.address || sa.address}`
        );
        if (statusRes.ok) {
          const statusData = await statusRes.json();
          if (statusData.active) {
            sendResponse({ ok: false, error: "Un heritage est deja actif." });
            return;
          }
        }

        const encodeRes = await fetch(`${origin}/api/legacy/encode-call`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            functionName: "registerLegacy",
            args: [cid, delaySeconds, gracePeriodSeconds, beneficiaries]
          })
        });
        if (!encodeRes.ok) {
          sendResponse({ ok: false, error: "Erreur d'encodage." });
          return;
        }
        const { calldata } = await encodeRes.json();

        logger.debug("[VK-bg] LEGACY_REGISTER: envoi tx on-chain...");
        const userOpHash = await sa.client.sendUserOperation({
          calls: [{ to: contractAddress, data: calldata, value: BigInt(0) }]
        });
        const receipt = await sa.client.waitForUserOperationReceipt({
          hash: userOpHash
        });
        const txHash = receipt.receipt.transactionHash;

        logger.debug("[VK-bg] LEGACY_REGISTER OK:", txHash);
        sendResponse({ ok: true, txHash });
      } catch (e) {
        logger.error("[VK-bg] LEGACY_REGISTER error:", e?.message);
        sendResponse({
          ok: false,
          error: e?.message || "Erreur inattendue."
        });
      }
    })();
    return true;
  });


  dispatch.set("LEGACY_REVOKE", (message, _sender, sendResponse) => {
    (async () => {
      try {

        const pwd = await getCachedPasswordAsync();
        if (!pwd) {
          sendResponse({ ok: false, error: "Vault verrouille." });
          return;
        }

        const secretKey = await getStoredSecretKey();
        await initIdentityFromPassword(pwd, secretKey);
        const sa = getIdentitySmartAccount();
        if (!sa) {
          sendResponse({ ok: false, error: "Smart Account non initialise." });
          return;
        }

        const contractAddress =
        process.env.LEGACY_CONTRACT_ADDRESS ||
        process.env.NEXT_PUBLIC_LEGACY_CONTRACT_ADDRESS ||
        null;
        if (!contractAddress) {
          sendResponse({ ok: false, error: "Contrat Legacy non configure." });
          return;
        }

        const REVOKE_SELECTOR = "0xe95825c3";
        logger.debug("[VK-bg] LEGACY_REVOKE: envoi tx on-chain...");
        const userOpHash = await sa.client.sendUserOperation({
          calls: [
          { to: contractAddress, data: REVOKE_SELECTOR, value: BigInt(0) }]

        });
        const receipt = await sa.client.waitForUserOperationReceipt({
          hash: userOpHash
        });
        const txHash = receipt.receipt.transactionHash;
        logger.debug("[VK-bg] LEGACY_REVOKE OK:", txHash);
        await chrome.storage.local.remove("vkLegacyLastHeartbeat");
        sendResponse({ ok: true, txHash });
      } catch (e) {
        logger.error("[VK-bg] LEGACY_REVOKE error:", e?.message);
        sendResponse({
          ok: false,
          error: e?.message || "Erreur inattendue."
        });
      }
    })();
    return true;
  });


  dispatch.set("LEGACY_HEARTBEAT", (message, _sender, sendResponse) => {
    (async () => {
      try {

        const pwd = await getCachedPasswordAsync();
        if (!pwd) {
          sendResponse({ ok: false, error: "Vault verrouille." });
          return;
        }

        const secretKey = await getStoredSecretKey();
        await initIdentityFromPassword(pwd, secretKey);
        const sa = getIdentitySmartAccount();
        if (!sa) {
          sendResponse({ ok: false, error: "Smart Account non initialise." });
          return;
        }

        const contractAddress =
        process.env.LEGACY_CONTRACT_ADDRESS ||
        process.env.NEXT_PUBLIC_LEGACY_CONTRACT_ADDRESS ||
        null;
        if (!contractAddress) {
          sendResponse({ ok: false, error: "Contrat Legacy non configure." });
          return;
        }

        const HEARTBEAT_SELECTOR = "0x3defb962";
        logger.debug("[VK-bg] LEGACY_HEARTBEAT: envoi tx on-chain...");
        const userOpHash = await sa.client.sendUserOperation({
          calls: [
          {
            to: contractAddress,
            data: HEARTBEAT_SELECTOR,
            value: BigInt(0)
          }]

        });
        const receipt = await sa.client.waitForUserOperationReceipt({
          hash: userOpHash
        });
        const txHash = receipt.receipt.transactionHash;
        await chrome.storage.local.set({ vkLegacyLastHeartbeat: Date.now() });
        logger.debug("[VK-bg] LEGACY_HEARTBEAT OK:", txHash);
        sendResponse({ ok: true, txHash });
      } catch (e) {
        const msg = e?.message || String(e);
        if (msg.includes("HeartbeatCooldown") || msg.includes("0xb6da93a7")) {
          await chrome.storage.local.set({
            vkLegacyLastHeartbeat: Date.now()
          });
          sendResponse({
            ok: true,
            message: "Cooldown actif -- heartbeat deja recent."
          });
        } else {
          logger.error("[VK-bg] LEGACY_HEARTBEAT error:", msg);
          sendResponse({ ok: false, error: msg });
        }
      }
    })();
    return true;
  });
}