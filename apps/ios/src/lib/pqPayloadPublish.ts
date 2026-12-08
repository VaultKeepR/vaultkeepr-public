/**
 * One payload, two names for the same salt.
 *
 * The dev-only PQ migration publishes the payload the app stores locally, but
 * the two sides disagree on the field name:
 * - iOS storage keeps the Argon2id salt as `saltHex`
 *   (`storage/vaultStorage.ts`, `StoredPayload.saltHex`), and cannot open a
 *   payload that lacks it;
 * - the upload route requires the same salt as `salt`, hex, at least 32 chars
 *   (`apps/web/src/app/api/ipfs/upload/route.ts:135-146`), which is also what
 *   the web and extension readers check (`background-src/vault-sync.js:398-402`).
 *
 * `toPublishedPayloadJson` returns the single form we both store and upload:
 * the original payload, unchanged, plus `salt` and `saltHex` carrying the same
 * bytes. Storing exactly what is published keeps local and remote identical.
 * A payload rebuilt from scratch (the migrated hybrid one) carries neither, so
 * the caller passes the salt it already knows as `knownSaltHex`.
 */
const HEX = /^[0-9a-fA-F]+$/;
const MIN_SALT_HEX_LENGTH = 32;

type SaltFields = Record<string, unknown> & {
  salt?: unknown;
  saltHex?: unknown;
};

function readHex(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/**
 * Adds `salt` and `saltHex` when only one of them is present, and refuses a
 * payload that carries no salt at all: the route would answer 400 and the app
 * would report `upload-failed` after the local write.
 */
export function toPublishedPayloadJson(payloadJson: string, knownSaltHex?: string): string {
  let parsed: SaltFields;
  try {
    parsed = JSON.parse(payloadJson) as SaltFields;
  } catch {
    throw new Error("Payload illisible : ce n'est pas du JSON.");
  }
  if (!parsed || typeof parsed !== "object") {
    throw new Error("Payload illisible : ce n'est pas un objet.");
  }

  const salt = readHex(parsed.salt) || readHex(parsed.saltHex) || readHex(knownSaltHex);
  if (!salt) throw new Error("Payload sans sel : publication impossible.");
  if (salt.length < MIN_SALT_HEX_LENGTH || !HEX.test(salt)) {
    throw new Error("Sel de payload invalide : publication impossible.");
  }

  return JSON.stringify({ ...parsed, salt, saltHex: salt });
}
