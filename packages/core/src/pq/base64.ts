/**
 * Base64 without any platform API.
 *
 * The vault runs on Node, Chromium, Hermes, Safari and Kotlin/Swift callers of
 * the JS bundle, and `atob`/`Buffer` are not available everywhere (Hermes has
 * neither). A small implementation keeps hybrid envelopes identical on every
 * platform and testable without a global polyfill.
 *
 * Standard alphabet, no padding omitted (`=` kept), strict decoding: anything
 * that is not canonical base64 is refused.
 */

const ALPHABET =
"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

const LOOKUP: Record<string, number> = {};
for (let i = 0; i < ALPHABET.length; i++) LOOKUP[ALPHABET[i]] = i;

export function bytesToBase64(bytes: Uint8Array): string {
  let out = "";
  let i = 0;

  for (; i + 2 < bytes.length; i += 3) {
    const chunk = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2];
    out +=
    ALPHABET[(chunk >> 18) & 63] +
    ALPHABET[(chunk >> 12) & 63] +
    ALPHABET[(chunk >> 6) & 63] +
    ALPHABET[chunk & 63];
  }

  const remaining = bytes.length - i;
  if (remaining === 1) {
    const chunk = bytes[i] << 16;
    out += ALPHABET[(chunk >> 18) & 63] + ALPHABET[(chunk >> 12) & 63] + "==";
  } else if (remaining === 2) {
    const chunk = (bytes[i] << 16) | (bytes[i + 1] << 8);
    out +=
    ALPHABET[(chunk >> 18) & 63] +
    ALPHABET[(chunk >> 12) & 63] +
    ALPHABET[(chunk >> 6) & 63] +
    "=";
  }

  return out;
}

export function base64ToBytes(input: string): Uint8Array {
  if (typeof input !== "string") {
    throw new Error("Invalid base64: not a string");
  }

  const trimmed = input.replace(/\s+/g, "");
  if (trimmed.length === 0) {
    throw new Error("Invalid base64: empty");
  }
  if (trimmed.length % 4 !== 0) {
    throw new Error("Invalid base64: bad length");
  }

  const padIndex = trimmed.indexOf("=");
  const body = padIndex === -1 ? trimmed : trimmed.slice(0, padIndex);
  const padding = trimmed.length - body.length;
  if (padding > 2) {
    throw new Error("Invalid base64: bad padding");
  }
  if (padIndex !== -1 && !/^={1,2}$/.test(trimmed.slice(padIndex))) {
    throw new Error("Invalid base64: bad padding");
  }

  const out = new Uint8Array((body.length * 3) >> 2);
  let outIndex = 0;
  let buffer = 0;
  let bits = 0;

  for (const char of body) {
    const value = LOOKUP[char];
    if (value === undefined) {
      throw new Error("Invalid base64: bad character");
    }
    buffer = (buffer << 6) | value;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out[outIndex++] = (buffer >> bits) & 0xff;
    }
  }

  return out;
}
