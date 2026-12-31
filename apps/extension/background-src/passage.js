/**
 * One-time passage of a key-less account to a secret key (keyPassage.ts, passageClient.ts).
 *
 * PASSAGE_RUN refuses while PASSAGE_ENABLED is false. The read of the legacy pointer
 * (refreshKeylessPassageState) is read-only: it runs at every password unlock of a key-less device,
 * whatever the flag, so the pointer write guard knows the state.
 *
 * The legacy owner is the password identity: getHiddenWalletFromPassword(password), the same address
 * that uploadToIpfsFromExtension uses for a key-less device (its effectiveAddress). The server stores
 * the legacy pointer under that address (lowercased).
 */
import "./argon2-provider.js";
import {
  PASSAGE_ENABLED,
  computeSmartAccountAddress,
  generateSecretKey,
  initIdentityFromPassword,
  readPassageState,
  runPassageWith } from
"@vaultkeepr/smart-account";
import { formatAutosaveDelegationMessage } from "@vaultkeepr/wallet-messages";
import { getHiddenWalletFromPassword, getHiddenWalletFromSecretKey } from "@vaultkeepr/core";
import { logger } from "@vaultkeepr/logger";
import { getApiOrigin } from "./vault-sync.js";
import {
  cacheSecretKeyInSession,
  clearPassageStateCache,
  forgetSessionSecretKey,
  getCachedPasswordAsync,
  getPassageStateCache,
  getStoredSecretKey,
  isCommittedSecretKeyStored,
  pendingSecretKeyStorage,
  setPassageStateCache } from
"./storage.js";

const PASSAGE_TIMEOUT_MS = 15000;

function timedFetch(input, init = {}) {
  const signal = init.signal ?? AbortSignal.timeout(PASSAGE_TIMEOUT_MS);
  return fetch(input, { ...init, signal });
}

function randomSessionId() {
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Commits the pending key: stores it as the account key, checks the stored copy, refreshes the
 * in-memory identity. Throws if the key is not durably stored, so the pending key is kept for a retry.
 */
async function activatePassageKey(password, secretKey) {
  await cacheSecretKeyInSession(secretKey);
  if (!(await isCommittedSecretKeyStored(secretKey))) {
    await forgetSessionSecretKey();
    throw new Error("passage: committed key not stored");
  }
  try {
    await initIdentityFromPassword(password, secretKey);
  } catch (e) {
    logger.warn("[VK-bg] passage: identity refresh failed:", e?.message);
  }
  await clearPassageStateCache();
}

/** The PassageEnv of the passage, built from this extension's data. The password must be unlocked. */
async function buildPassageEnv(password) {
  const legacy = await getHiddenWalletFromPassword(password);
  const apiBase = (await getApiOrigin()).replace(/\/$/, "");
  return {
    apiBase,
    fetch: timedFetch,
    legacyAddress: legacy.address,
    signLegacy: (message) => legacy.signMessage({ message }),
    signWithKey: async (secretKey, message) =>
    (await getHiddenWalletFromSecretKey(secretKey)).signMessage({ message }),
    smartAccountOf: async (secretKey) =>
    computeSmartAccountAddress(await getHiddenWalletFromSecretKey(secretKey)),
    formatDelegation: (sessionId, expiryTimestamp) =>
    formatAutosaveDelegationMessage(sessionId, expiryTimestamp),
    newSecretKey: generateSecretKey,
    newSessionId: randomSessionId,
    now: Date.now,
    pending: pendingSecretKeyStorage,
    activate: (secretKey) => activatePassageKey(password, secretKey)
  };
}

/**
 * Reads the legacy pointer of the key-less account behind this password and caches its state for
 * the write guard. Read-only. Never throws: a failed read leaves the state unknown.
 * Returns the IdentityState kind, or "unknown".
 */
export async function refreshKeylessPassageState(password) {
  try {
    const env = await buildPassageEnv(password);
    const state = await readPassageState(env, false);
    await setPassageStateCache({ address: env.legacyAddress, kind: state.kind });
    return state.kind;
  } catch (e) {
    await clearPassageStateCache();
    logger.warn("[VK-bg] passage state read failed:", e?.message);
    return "unknown";
  }
}

async function passageStateNow() {
  if (await getStoredSecretKey()) return { ok: true, state: "ready" };
  const password = await getCachedPasswordAsync();
  if (!password) return { ok: false, error: "locked" };
  const legacy = await getHiddenWalletFromPassword(password);
  const cached = await getPassageStateCache();
  if (cached && cached.address === legacy.address.toLowerCase()) {
    return { ok: true, state: cached.kind };
  }
  const state = await refreshKeylessPassageState(password);
  return state === "unknown" ? { ok: false, error: "unavailable" } : { ok: true, state };
}

async function passageRunNow() {
  if (!PASSAGE_ENABLED) return { ok: false, error: "disabled" };
  if (await getStoredSecretKey()) return { ok: true, status: "already_keyed" };
  const password = await getCachedPasswordAsync();
  if (!password) return { ok: false, error: "locked" };
  try {
    const env = await buildPassageEnv(password);
    const result = await runPassageWith(env, false);
    await clearPassageStateCache();
    // Only "moved" created and activated a key. Other outcomes (nothing to pass, already moved to another key) are not success.
    if (result.status !== "moved") return { ok: false, error: result.status };
    return { ok: true, status: "moved" };
  } catch (e) {
    logger.warn("[VK-bg] passage failed:", e?.message);
    return { ok: false, error: "failed" };
  }
}

/** Popup pages only: the messages carry the account key state, never content-script traffic. */
function isExtensionPage(sender) {
  return !sender?.tab && sender?.id === chrome.runtime.id;
}

export function registerPassageHandlers(dispatch) {
  dispatch.set("PASSAGE_STATE", (_message, sender, sendResponse) => {
    if (!isExtensionPage(sender)) {
      sendResponse({ ok: false, error: "forbidden" });
      return true;
    }
    (async () => {
      try {
        sendResponse(await passageStateNow());
      } catch (e) {
        logger.warn("[VK-bg] PASSAGE_STATE failed:", e?.message);
        sendResponse({ ok: false, error: "failed" });
      }
    })();
    return true;
  });

  dispatch.set("PASSAGE_RUN", (_message, sender, sendResponse) => {
    if (!isExtensionPage(sender)) {
      sendResponse({ ok: false, error: "forbidden" });
      return true;
    }
    (async () => {
      try {
        sendResponse(await passageRunNow());
      } catch (e) {
        logger.warn("[VK-bg] PASSAGE_RUN failed:", e?.message);
        sendResponse({ ok: false, error: "failed" });
      }
    })();
    return true;
  });
}
