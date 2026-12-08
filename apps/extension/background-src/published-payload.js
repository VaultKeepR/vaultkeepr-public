/**
 * One door for every published payload the extension reads.
 *
 * The format rules live in `@vaultkeepr/core` (`parsePublishedPayload`): which
 * version a blob is, whether it carries the salt the upload route demands, and
 * whether its envelope matches that version. This module is the extension's
 * side of that boundary: it pins the highest version the extension implements
 * and turns a typed refusal into an error the popup can show, keeping the code
 * and the announced version on it for telemetry.
 */
import {
  EXTENSION_MAX_PAYLOAD_VERSION,
  PublishedPayloadError,
  parsePublishedPayload
} from "@vaultkeepr/core";

/**
 * Highest published payload version this build reads. The extension hands v3
 * and above to a VaultKeepR tab, so it only needs to recognise a newer blob to
 * ask for an update instead of reporting a corrupt vault.
 */
export const MAX_PUBLISHED_PAYLOAD_VERSION = EXTENSION_MAX_PAYLOAD_VERSION;

const MESSAGES = {
  "version-too-new": (version) =>
  `Ce coffre a été publié par une version plus récente de VaultKeepR (v${version ?? "?"}). Mettez VaultKeepR à jour pour l'ouvrir.`,
  "no-salt": () => "Format de payload invalide.",
  "alg-version-mismatch": () =>
  "Ce coffre utilise une enveloppe incompatible avec la version qu'il annonce : mettez VaultKeepR à jour pour l'ouvrir.",
  "unknown-alg": () =>
  "Ce coffre utilise un algorithme que cette version de VaultKeepR ne sait pas ouvrir.",
  malformed: () => "Format de payload invalide."
};

/**
 * Maps a typed refusal to a user-facing error. The original code and version
 * stay attached, so a caller can log `downgrade-attempt { code, version }`
 * without parsing the message.
 */
export function publishedPayloadFailure(error) {
  if (!(error instanceof PublishedPayloadError)) return error;
  const build = MESSAGES[error.code] ?? MESSAGES.malformed;
  const wrapped = new Error(build(error.version));
  wrapped.code = error.code;
  if (error.version !== undefined) wrapped.payloadVersion = error.version;
  wrapped.cause = error;
  return wrapped;
}

/** Parses a published payload or throws the extension's mapped error. */
export function readPublishedPayload(raw) {
  try {
    return parsePublishedPayload(raw, {
      maxVersion: MAX_PUBLISHED_PAYLOAD_VERSION
    });
  } catch (error) {
    throw publishedPayloadFailure(error);
  }
}
