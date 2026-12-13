/**
 * Per-credential PRF password envelopes.
 *
 * A v2 PRF envelope is sealed with the PRF output of one credential and binds that
 * credential id as AES-GCM additional data, so it can only be opened by the credential
 * that produced it. Keeping one envelope per enrolled credential is therefore the only
 * shape that lets several passkeys unlock the same vault: a single blob re-sealed on the
 * newest credential locks out every other one.
 *
 * The map is additive under its own storage key. The legacy single
 * `vaultKeeperPrfCachedPassword` blob is still read and written for older code paths and
 * for profiles written by 1.8.13; nothing is migrated destructively.
 */
import {
  decryptPasswordFromPrf,
  isPrfEncryptedBlob } from
"./prf-password-crypto.js";

export const PRF_ENVELOPES_STORAGE_KEY = "vaultKeeperPrfPasswordEnvelopes";

/**
 * Keep only well formed `credentialId -> envelope` entries.
 * Envelope values are never trusted because they are stored: every one of them still has
 * to authenticate under AES-GCM before any plaintext is used.
 */
export function sanitizeEnvelopeMap(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out = {};
  for (const [credentialId, blob] of Object.entries(raw)) {
    if (typeof credentialId !== "string" || !credentialId) continue;
    if (!isPrfEncryptedBlob(blob)) continue;
    out[credentialId] = blob;
  }
  return out;
}

export function upsertEnvelope(map, credentialId, blob) {
  const next = sanitizeEnvelopeMap(map);
  if (typeof credentialId !== "string" || !credentialId) return next;
  if (!isPrfEncryptedBlob(blob)) return next;
  next[credentialId] = blob;
  return next;
}

export function removeEnvelope(map, credentialId) {
  const next = sanitizeEnvelopeMap(map);
  if (typeof credentialId === "string" && credentialId) delete next[credentialId];
  return next;
}

/**
 * Find the cached vault password that this PRF output can actually open.
 *
 * Selection is cryptographic, not positional: every candidate envelope is tried with its
 * own credential id as additional data, and only the one whose AEAD tag authenticates is
 * accepted. The credential the user presented is tried first so the common case costs one
 * attempt; a mismatch is not a fallback to another credential's blob.
 *
 * @param {object} options
 * @param {Record<string, string>} [options.envelopes] per-credential envelopes
 * @param {string[]} [options.legacyCandidates] legacy single blobs, most specific first
 * @param {string} options.prfKey PRF output of the credential the user used
 * @param {string|null} [options.credentialId] credential the user used, when known
 * @returns {Promise<{password: string|null, kid: string|null, source: string|null,
 *   attempted: number, blob: string|null}>}
 */
export async function resolvePrfCachedPassword({
  envelopes,
  legacyCandidates,
  prfKey,
  credentialId
} = {}) {
  const map = sanitizeEnvelopeMap(envelopes);
  const candidates = [];
  const seenBlobs = new Set();

  const addCandidate = (kid, blob, source) => {
    if (!isPrfEncryptedBlob(blob) || seenBlobs.has(blob)) return;
    seenBlobs.add(blob);
    candidates.push({ kid: kid || null, blob, source });
  };

  if (credentialId && map[credentialId]) {
    addCandidate(credentialId, map[credentialId], "envelope");
  }
  for (const kid of Object.keys(map)) {
    if (kid === credentialId) continue;
    addCandidate(kid, map[kid], "envelope");
  }
  for (const blob of Array.isArray(legacyCandidates) ? legacyCandidates : []) {
    addCandidate(envelopeKid(blob), blob, "legacy-blob");
  }

  if (typeof prfKey !== "string" || prfKey.length === 0) {
    return {
      password: null,
      kid: null,
      source: null,
      attempted: candidates.length,
      blob: null
    };
  }

  let attempted = 0;
  for (const candidate of candidates) {
    attempted++;
    try {
      const password = await decryptPasswordFromPrf(
        candidate.blob,
        prfKey,
        candidate.kid || credentialId || undefined
      );
      return {
        password,
        kid: candidate.kid,
        source: candidate.source,
        attempted,
        blob: candidate.blob
      };
    } catch {
      // Expected while probing: this envelope was not sealed for this PRF output.
    }
  }

  return { password: null, kid: null, source: null, attempted, blob: null };
}

/**
 * Credential id written in a v2 envelope, or null for a legacy v1 blob.
 * @param {string} blob
 * @returns {string|null}
 */
export function envelopeKid(blob) {
  try {
    const parsed = JSON.parse(blob);
    return typeof parsed?.kid === "string" && parsed.kid ? parsed.kid : null;
  } catch {
    return null;
  }
}
