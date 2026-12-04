import { hexToBytes } from "@noble/hashes/utils.js";
import { derivePairSecret, encryptForPair } from "@vaultkeepr/core";
import { logger, redactCid } from "@vaultkeepr/logger";

const EXEC_SESSION_KEY = "vkPairSendExec";
const POLL_INTERVAL_MS = 2500;
let pollTimer = null;

async function persistExec(exec) {
  await chrome.storage.session.set({ [EXEC_SESSION_KEY]: exec });
}

async function loadExec() {
  const data = await chrome.storage.session.get(EXEC_SESSION_KEY);
  return data?.[EXEC_SESSION_KEY] ?? null;
}

function startPolling(exec) {
  if (pollTimer) clearInterval(pollTimer);
  pollTimer = setInterval(() => {
    void pollOnce(exec);
  }, POLL_INTERVAL_MS);
  void pollOnce(exec);
}

function stopPolling() {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
  void chrome.alarms.clear("vk-pair-send-exec");
}

async function notifyPopup(exec, state) {
  try {
    await chrome.runtime.sendMessage({
      type: "VK_PAIR_SEND_STATUS",
      sessionId: exec.sessionId,
      state
    });
  } catch {}
}

async function finishExec(exec, state) {
  exec.state = state;
  await persistExec(exec);
  stopPolling();
  void chrome.alarms.clear("vk-pair-send-exec");
  try {
    await chrome.runtime.sendMessage({
      type: "VK_PAIR_SEND_STATUS",
      sessionId: exec.sessionId,
      state
    });
  } catch {}
  logger.debug("[VK-pairSend] finished", redactCid(exec.sessionId), state);
}

async function pollOnce(exec) {
  try {
    const res = await fetch(`${exec.apiBase}/api/pair/${exec.sessionId}/status`);
    if (res.status === 404 || res.status === 410) {
      await finishExec(exec, "expired");
      return;
    }
    if (!res.ok) return;
    const data = await res.json();
    if (Date.now() > exec.expiresAt) {
      await finishExec(exec, "expired");
      return;
    }
    if (data.receiverPublicKeyHex) {
      const sharedSecret = derivePairSecret(
        hexToBytes(exec.privateKeyHex),
        data.receiverPublicKeyHex
      );
      const encrypted = encryptForPair(exec.payloadJson, sharedSecret);
      await fetch(`${exec.apiBase}/api/pair/${exec.sessionId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sourcePublicKeyHex: exec.sourcePublicKeyHex,
          encryptedPayload: encrypted
        })
      });
      await finishExec(exec, "sent");
      return;
    }
  } catch (e) {
    logger.debug("[VK-pairSend] poll error", String(e));
  }
}

export function startPairSendExec(exec) {
  const stored = {
    sessionId: exec.sessionId,
    expiresAt: exec.expiresAt,
    apiBase: exec.apiBase,
    sourcePublicKeyHex: exec.sourcePublicKeyHex,
    privateKeyHex: exec.privateKeyHex,
    payloadJson: exec.payloadJson,
    state: "waiting"
  };
  void chrome.alarms.create("vk-pair-send-exec", { periodInMinutes: 0.5 });
  return persistExec(stored).then(() => startPolling(stored));
}

export async function resumePairSendExecs() {
  const stored = await loadExec();
  if (!stored) return;
  if (stored.state === "sent" || stored.state === "expired") {
    await chrome.storage.session.remove(EXEC_SESSION_KEY);
    stopPolling();
    void chrome.alarms.clear("vk-pair-send-exec");
    return;
  }
  if (Date.now() > stored.expiresAt) {
    await finishExec(stored, "expired");
    return;
  }
  startPolling(stored);
}

export async function execPairSendStatus(sessionId) {
  const stored = await loadExec();
  if (!stored || stored.sessionId !== sessionId) return null;
  return { state: stored.state };
}

export function logExecState(exec) {
  logger.debug("[VK-pairSend] exec", redactCid(exec.sessionId));
}