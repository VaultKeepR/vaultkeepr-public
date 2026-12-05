// Pure passkey export logic: entry -> credential-provider payload, no react-native
// (importable by vitest without mocks). Consumed by autofillStorage.ts.

export type PasskeyCredential = {
  id: string;
  rpId: string;
  rpName: string;
  userName: string;
  userDisplayName: string;
  userId: string;
  // userHandle sent to the relying party: userId decoded as base64url when it is one,
  // UTF-8 bytes of the raw string otherwise (Android caps it at 64 bytes).
  userHandle: string;
  credentialId: string;
  privateKeyHex: string;
  publicKeyHex: string;
  counter: number;
  createdAt: string;
};

// Passkey entries arrive through the IPFS sync with the extension's shape; VaultEntry
// doesn't carry the passkey fields, so type them structurally here.
type PasskeyEntryLike = {
  id: string;
  type?: string;
  rpId?: string;
  rpName?: string;
  userName?: string;
  userDisplayName?: string;
  userId?: string;
  credentialId?: string;
  privateKeyHex?: string;
  publicKeyHex?: string;
  counter?: number;
  createdAt?: string;
  username?: string;
};

const B64URL_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

function base64UrlDecodeBytes(s: string): Uint8Array | null {
  if (!s || s.length % 4 === 1) return null;
  const bytes: number[] = [];
  let acc = 0;
  let bits = 0;
  for (const c of s) {
    const v = B64URL_ALPHABET.indexOf(c);
    if (v < 0) return null;
    acc = (acc << 6) | v;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((acc >> bits) & 0xff);
    }
  }
  return new Uint8Array(bytes);
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let out = "";
  let acc = 0;
  let bits = 0;
  for (const b of bytes) {
    acc = (acc << 8) | b;
    bits += 8;
    while (bits >= 6) {
      bits -= 6;
      out += B64URL_ALPHABET[(acc >> bits) & 0x3f];
    }
  }
  if (bits > 0) out += B64URL_ALPHABET[(acc << (6 - bits)) & 0x3f];
  return out;
}

export function userHandleOf(userId: string): string {
  const decoded = base64UrlDecodeBytes((userId ?? "").trim());
  if (decoded) return bytesToBase64Url(decoded);
  return bytesToBase64Url(new TextEncoder().encode(userId ?? ""));
}

export function passkeyCredentialFromEntry(e: PasskeyEntryLike): PasskeyCredential {
  return {
    id: e.id,
    rpId: e.rpId ?? "",
    rpName: e.rpName ?? "",
    userName: e.userName ?? e.username ?? "",
    userDisplayName: e.userDisplayName ?? e.userName ?? e.username ?? "",
    userId: e.userId ?? "",
    userHandle: userHandleOf(e.userId ?? ""),
    credentialId: e.credentialId ?? "",
    privateKeyHex: e.privateKeyHex ?? "",
    publicKeyHex: e.publicKeyHex ?? "",
    counter: typeof e.counter === "number" ? e.counter : 0,
    createdAt: e.createdAt ?? ""
  };
}

export function passkeysFromVault(entries: unknown[]): PasskeyCredential[] {
  return (entries as PasskeyEntryLike[]).
  filter((e) => e.type === "passkey").
  map(passkeyCredentialFromEntry);
}
