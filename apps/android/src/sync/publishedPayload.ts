/**
 * One door for every published payload this app reads from IPFS.
 *
 * The format rules live in `@vaultkeepr/core` (`parsePublishedPayload`): which
 * version a blob is, whether it carries the salt the upload route demands, and
 * whether its envelope matches that version. This module pins the highest
 * version the app implements, and turns a typed refusal into the message the
 * sync screen shows, keeping the code and the announced version on the error
 * for telemetry.
 */
import {
  MOBILE_MAX_PAYLOAD_VERSION,
  PublishedPayloadError,
  parsePublishedPayload,
  type PublishedPayload
} from "@vaultkeepr/core";

/** Highest published payload version this build opens. */
export const MAX_PUBLISHED_PAYLOAD_VERSION = MOBILE_MAX_PAYLOAD_VERSION;

const MESSAGES: Record<string, (version?: number) => string> = {
  "version-too-new": (version) =>
  `Ce coffre a été publié par une version plus récente de VaultKeepR (v${version ?? "?"}). Mettez l'application à jour pour l'ouvrir.`,
  "no-salt": () => "Format de payload invalide.",
  "alg-version-mismatch": () =>
  "Ce coffre utilise une enveloppe incompatible avec la version qu'il annonce : mettez VaultKeepR à jour pour l'ouvrir.",
  "unknown-alg": () =>
  "Ce coffre utilise un algorithme que cette version de VaultKeepR ne sait pas ouvrir.",
  malformed: () => "Format de payload invalide."
};

/**
 * Maps a typed refusal to a user-facing error. The code and version stay
 * attached, so a caller can log `downgrade-attempt { code, version }` without
 * parsing the message.
 */
export function publishedPayloadFailure(error: unknown): unknown {
  if (!(error instanceof PublishedPayloadError)) return error;
  const build = MESSAGES[error.code] ?? MESSAGES.malformed;
  const wrapped = new Error(build(error.version));
  (wrapped as Error & { code?: string; payloadVersion?: number }).code = error.code;
  if (error.version !== undefined) {
    (wrapped as Error & { payloadVersion?: number }).payloadVersion = error.version;
  }
  (wrapped as Error & { cause?: unknown }).cause = error;
  return wrapped;
}

/**
 * Parses a published payload (JSON text or an already parsed object) or throws
 * the app's mapped error.
 */
export function readPublishedPayload(raw: unknown): PublishedPayload {
  try {
    return parsePublishedPayload(raw, { maxVersion: MAX_PUBLISHED_PAYLOAD_VERSION });
  } catch (error) {
    throw publishedPayloadFailure(error);
  }
}
