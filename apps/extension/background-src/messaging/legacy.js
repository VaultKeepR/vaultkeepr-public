import "../argon2-provider.js";
import { getStoredSecretKey, getCachedPasswordAsync } from "../storage.js";
import { getApiOrigin, fetchCidFromApi } from "../vault-sync.js";
import {
  computeSmartAccountAddress,
  initIdentityFromPassword,
  getIdentitySmartAccount } from
"@vaultkeepr/smart-account";
import {
  armLegacyFromClient,
  revokeLegacyOnChain,
  sendHeartbeatOnChain } from
"@vaultkeepr/legacy";
import { getHiddenWalletFromSecretKey, localAccountFromPrivateKey } from "@vaultkeepr/core";
import { logger } from "@vaultkeepr/logger";
import {
  savePendingLegacyClaims,
  promoteLegacyClaims,
  dropLegacyPendingClaims,
  loadLegacyClaims,
  clearLegacyClaims } from
"../legacy-claims.js";

const ADDRESS_RE = /^0x[0-9a-fA-F]{40}$/;
const SECRET_KEY_RE = /^[0-9a-fA-F]{64}$/;
const SYNC_STATE_KEY = "vaultKeeperStorachaSync";

async function readConfig() {
  try {
    const res = await fetch(chrome.runtime.getURL("config.json"));
    const cfg = await res.json();
    return cfg && typeof cfg === "object" ? cfg : {};
  } catch {
    return {};
  }
}

async function siteOrigin() {
  const cfg = await readConfig();
  return String(cfg.siteUrl || "https://vaultkeepr.xyz").replace(/\/+$/, "");
}

function normalizeBeneficiaries(raw) {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > 5) return null;
  const normalized = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") return null;
    const label = typeof item.label === "string" ? item.label.trim() : "";
    if (!label) return null;
    const email = typeof item.email === "string" && item.email.trim() ? item.email.trim() : undefined;
    let address;
    if (typeof item.address === "string" && item.address.trim()) {
      if (!ADDRESS_RE.test(item.address.trim())) return null;
      address = item.address.trim();
    }
    if (!email && !address) return null;
    normalized.push({ label, ...(email ? { email } : {}), ...(address ? { address } : {}) });
  }
  return normalized;
}

async function resolveCurrentCid(hiddenWalletAddress) {
  let cid = null;
  try {
    cid = await fetchCidFromApi(hiddenWalletAddress);
  } catch {}
  if (!cid) {
    try {
      const stored = await chrome.storage.local.get(SYNC_STATE_KEY);
      const candidate = stored?.[SYNC_STATE_KEY]?.vaultCid;
      if (typeof candidate === "string" && candidate) cid = candidate;
    } catch {}
  }
  return cid;
}

async function prepareOwnerIdentity() {
  const pwd = await getCachedPasswordAsync();
  if (!pwd) throw new Error("legacyErrorVaultLocked");
  const secretKey = await getStoredSecretKey();
  if (!secretKey || !SECRET_KEY_RE.test(secretKey)) throw new Error("legacyErrorNoSecretKey");
  const hw = await getHiddenWalletFromSecretKey(secretKey);
  await initIdentityFromPassword(pwd, secretKey);
  const sa = getIdentitySmartAccount();
  if (!sa) throw new Error("legacyErrorNoIdentity");
  return { pwd, secretKey, hw, sa };
}

function normalizeError(error, revokedActive) {
  const msg = error?.message || String(error || "");
  if (revokedActive && msg !== "legacyErrorRevocation") return "legacyErrorRearmRevoked";
  if (msg.startsWith("legacyError")) return msg;
  return "legacyErrorActivation";
}

export function registerLegacyHandlers(dispatch) {
  dispatch.set("LEGACY_REGISTER", (message, _sender, sendResponse) => {
    (async () => {
      let owner = "";
      let pendingCid = null;
      let revokedActive = false;
      try {
        const beneficiaries = normalizeBeneficiaries(message?.beneficiaries);
        if (!beneficiaries) throw new Error("legacyErrorActivation");
        const delayDays = Number(message?.delayDays);
        const graceDays = Number(message?.graceDays);
        if (!Number.isFinite(delayDays) || !Number.isFinite(graceDays)) {
          throw new Error("legacyErrorActivation");
        }

        const { secretKey, hw, sa } = await prepareOwnerIdentity();
        owner = sa.address;
        const vaultCid = await resolveCurrentCid(hw.address);
        if (!vaultCid) throw new Error("legacyErrorNoVaultCid");
        const apiBaseUrl = await getApiOrigin();
        const claimBaseUrl = await siteOrigin();

        if (message?.rearm) {
          const revoked = await revokeLegacyOnChain(sa);
          if (!revoked) throw new Error("legacyErrorRevocation");
          revokedActive = true;
          await clearLegacyClaims(owner);
        }

        const result = await armLegacyFromClient({
          ownerAddress: owner,
          walletAddress: hw.address,
          masterKey: secretKey,
          vaultSecretKey: secretKey,
          vaultCid,
          delayDays,
          gracePeriodDays: graceDays,
          beneficiaries,
          apiBaseUrl,
          claimBaseUrl,
          signMessage: (proofMessage) => hw.signMessage({ message: proofMessage }),
          smartAccount: sa,
          addressForClaimSecret: async (privateKeyHex) =>
            computeSmartAccountAddress(localAccountFromPrivateKey(privateKeyHex)),
          onEnvelopeReady: async ({ envelopeCid, claims }) => {
            const saved = await savePendingLegacyClaims(owner, envelopeCid, claims);
            if (!saved) throw new Error("legacyErrorClaimsNotSaved");
            pendingCid = envelopeCid;
          },
          registration: {
            onOutcome: (outcome) => {
              if (
                pendingCid &&
                (outcome.kind === "refused-before-submit" || outcome.kind === "confirmed-revert")
              ) {
                void dropLegacyPendingClaims(owner, pendingCid);
              }
            }
          }
        });
        await promoteLegacyClaims(owner, result.envelopeCid);
        sendResponse({ ok: true, txHash: result.txHash, envelopeCid: result.envelopeCid });
      } catch (e) {
        const error = normalizeError(e, revokedActive);
        logger.warn("[VK-bg] LEGACY_REGISTER failed:", error);
        sendResponse({ ok: false, error });
      }
    })();
    return true;
  });

  dispatch.set("LEGACY_GET_CLAIMS", (message, _sender, sendResponse) => {
    (async () => {
      try {
        let owner = typeof message?.ownerAddress === "string" && ADDRESS_RE.test(message.ownerAddress)
          ? message.ownerAddress
          : "";
        if (!owner) {
          const sess = await chrome.storage.session.get("vaultKeeperSAAddress");
          if (typeof sess?.vaultKeeperSAAddress === "string" && ADDRESS_RE.test(sess.vaultKeeperSAAddress)) {
            owner = sess.vaultKeeperSAAddress;
          }
        }
        if (!owner) {
          sendResponse({ ok: false, claims: null });
          return;
        }
        const record = await loadLegacyClaims(owner);
        sendResponse({ ok: true, claims: record });
      } catch {
        sendResponse({ ok: false, claims: null });
      }
    })();
    return true;
  });

  dispatch.set("LEGACY_REVOKE", (_message, _sender, sendResponse) => {
    (async () => {
      try {
        const { sa } = await prepareOwnerIdentity();
        const txHash = await revokeLegacyOnChain(sa);
        if (!txHash) throw new Error("legacyErrorRevocation");
        logger.debug("[VK-bg] LEGACY_REVOKE OK:", txHash);
        await chrome.storage.local.remove("vkLegacyLastHeartbeat");
        await clearLegacyClaims(sa.address);
        sendResponse({ ok: true, txHash });
      } catch (e) {
        const error = normalizeError(e, false);
        logger.warn("[VK-bg] LEGACY_REVOKE failed:", error);
        sendResponse({ ok: false, error });
      }
    })();
    return true;
  });

  dispatch.set("LEGACY_HEARTBEAT", (_message, _sender, sendResponse) => {
    (async () => {
      try {
        const { sa } = await prepareOwnerIdentity();
        const txHash = await sendHeartbeatOnChain(sa);
        if (!txHash) {
          sendResponse({ ok: false, error: "legacyErrorHeartbeat" });
          return;
        }
        await chrome.storage.local.set({ vkLegacyLastHeartbeat: Date.now() });
        logger.debug("[VK-bg] LEGACY_HEARTBEAT OK:", txHash);
        sendResponse({ ok: true, txHash });
      } catch (e) {
        const error = normalizeError(e, false);
        logger.warn("[VK-bg] LEGACY_HEARTBEAT failed:", error);
        sendResponse({ ok: false, error });
      }
    })();
    return true;
  });
}
