import { randomBytes, createHmac } from "crypto";










const CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const SEGMENT_LENGTH = 4;
const PAYLOAD_SEGMENTS = 3;

function getHmacSecret(): string {
  const secret = process.env.LICENSE_HMAC_SECRET?.trim();
  if (!secret) {
    throw new Error(
      "LICENSE_HMAC_SECRET is not configured. " +
      "Set it in your environment variables (at least 32 random characters)."
    );
  }
  return secret;
}

function encodeBytes(bytes: Buffer, length: number): string {
  let s = "";
  for (let i = 0; i < length; i++) {
    s += CHARS[bytes[i]! % CHARS.length];
  }
  return s;
}

function randomSegment(): string {
  return encodeBytes(randomBytes(SEGMENT_LENGTH), SEGMENT_LENGTH);
}




function hmacSegment(payload: string): string {
  const secret = getHmacSecret();
  const digest = createHmac("sha256", secret).update(payload).digest();
  return encodeBytes(digest, SEGMENT_LENGTH);
}





export function generateLicenseKey(): string {
  const payloadParts: string[] = [];
  for (let i = 0; i < PAYLOAD_SEGMENTS; i++) {
    payloadParts.push(randomSegment());
  }
  const payload = payloadParts.join("-");
  const sig = hmacSegment(payload);
  return `VK-${payload}-${sig}`;
}






export function verifyLicenseKey(key: string): boolean {
  const trimmed = key.trim().toUpperCase();

  const parts = trimmed.split("-");
  if (parts.length !== 5 || parts[0] !== "VK") return false;
  for (let i = 1; i <= 4; i++) {
    if (parts[i]!.length !== SEGMENT_LENGTH) return false;
  }
  const payload = `${parts[1]}-${parts[2]}-${parts[3]}`;
  const expectedSig = hmacSegment(payload);

  const actual = parts[4]!;
  if (actual.length !== expectedSig.length) return false;
  let diff = 0;
  for (let i = 0; i < actual.length; i++) {
    diff |= actual.charCodeAt(i) ^ expectedSig.charCodeAt(i);
  }
  return diff === 0;
}