

























export const PAYLOAD_VERSION_V1 = 1;
export const PAYLOAD_VERSION_V2 = 2;
export const PAYLOAD_VERSION_V3 = 3;

export const PAYLOAD_VERSION_V4 = 4;

/**
 * v5: the master key is sealed by a hybrid X25519 + ML-KEM-768 envelope
 * instead of the secp256k1 one. Readers accept it on every platform; writers
 * still emit v4 unless the post-quantum write flag is on
 * (`isPqHybridWriteEnabled`), because no client may publish a payload the
 * fleet cannot open.
 */
export const PAYLOAD_VERSION_V5 = 5;

export const PAYLOAD_VERSION_CURRENT = PAYLOAD_VERSION_V4;

/**
 * First release that can open a v5 payload (hybrid envelope).
 * Below it, every pointer version is readable by the shipped fleet, so the
 * read API exposes no floor at all (`null`) rather than an invented one.
 */
export const MIN_READER_VERSION_HYBRID = "1.8.13";

/**
 * Reader floor a client must reach before it can open a payload of that version,
 * or `null` when no shipped reader is too old for it.
 */
export function minReaderVersionFor(payloadVersion: number): string | null {
  if (!Number.isInteger(payloadVersion)) return null;
  if (payloadVersion < PAYLOAD_VERSION_V1 || payloadVersion > PAYLOAD_VERSION_V5) return null;
  return payloadVersion >= PAYLOAD_VERSION_V5 ? MIN_READER_VERSION_HYBRID : null;
}


export const MOBILE_MIN_PAYLOAD_VERSION = PAYLOAD_VERSION_V3;

export const MOBILE_MAX_PAYLOAD_VERSION = PAYLOAD_VERSION_V5;


export const EXTENSION_MIN_PAYLOAD_VERSION = PAYLOAD_VERSION_V2;

export const EXTENSION_MAX_PAYLOAD_VERSION = PAYLOAD_VERSION_V5;





export type PayloadVersion =
typeof PAYLOAD_VERSION_V1 |
typeof PAYLOAD_VERSION_V2 |
typeof PAYLOAD_VERSION_V3 |
typeof PAYLOAD_VERSION_V4 |
typeof PAYLOAD_VERSION_V5;






export function isCurrentPayloadVersion(version: number): boolean {
  return version === PAYLOAD_VERSION_CURRENT;
}







export function isAcceptablePayloadVersion(
version: number,
platform: "mobile" | "extension")
: boolean {
  if (platform === "mobile") {
    return version >= MOBILE_MIN_PAYLOAD_VERSION && version <= MOBILE_MAX_PAYLOAD_VERSION;
  }
  return (
    version >= EXTENSION_MIN_PAYLOAD_VERSION && version <= EXTENSION_MAX_PAYLOAD_VERSION);

}