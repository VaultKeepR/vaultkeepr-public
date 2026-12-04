import type {DeriveKeyFn} from "./ipfsSync";

/**
 * Key for the signature-based (V3) fallback. When a WebView derivation is given, Argon2 runs there: the JS
 * derivation blocks the phone's UI thread for seconds per attempt, and a wrong password triggers it on every
 * attempt. Same inputs and parameters as the JS derivation, so the key is the same.
 */
export async function deriveV3Key(
  webviewDerive: DeriveKeyFn | null,
  jsDerive: (password: string, signatureHex: string, salt: Uint8Array) => Uint8Array,
  password: string,
  normalizedSig: string,
  salt: Uint8Array
): Promise<Uint8Array> {
  return webviewDerive ? webviewDerive(password, normalizedSig, salt) : jsDerive(password, normalizedSig, salt);
}
