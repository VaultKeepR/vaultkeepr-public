/**
 * WebAuthn option builders for the extension's PRF passkey.
 *
 * Chromium maps an extension's own RP ID to the canonical
 * `chrome-extension://<extension-id>` relying party (see
 * ChromeWebAuthenticationDelegate::MaybeGetRelyingPartyIdOverride). Sending
 * `chrome.runtime.id` explicitly keeps create and get on that exact RP ID
 * instead of depending on the browser's default for an omitted field.
 *
 * Credential descriptors deliberately omit `transports`: a hardcoded
 * ["internal"] hint hid synced/phone passkeys after a Chrome update and made
 * Chrome report "No passkeys for chrome-extension on this device".
 */

export const PRF_SALT_TEXT = "VaultKeepR-PRF-Bootstrap";

export function buildPrfSalt(): Uint8Array {
  const salt = new Uint8Array(32);
  salt.set(new TextEncoder().encode(PRF_SALT_TEXT).slice(0, 32));
  return salt;
}

export function getExtensionRpId(): string | undefined {
  try {
    const id = typeof chrome !== "undefined" ? chrome.runtime?.id : undefined;
    return typeof id === "string" && id.length > 0 ? id : undefined;
  } catch {
    return undefined;
  }
}

export function decodeCredentialId(credentialId: string): ArrayBuffer {
  const b64 = credentialId.replace(/-/g, "+").replace(/_/g, "/");
  const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
  const binary = atob(padded);
  const rawId = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) rawId[i] = binary.charCodeAt(i);
  return rawId.buffer;
}

export function toCredentialDescriptor(id: BufferSource): PublicKeyCredentialDescriptor {
  return { id, type: "public-key" };
}

export function buildAllowCredentials(
  prfData: Array<{ credentialId: string }>
): PublicKeyCredentialDescriptor[] {
  return prfData.map((cred) =>
    toCredentialDescriptor(decodeCredentialId(cred.credentialId))
  );
}

export function buildPrfGetOptions(params: {
  allowCredentials?: PublicKeyCredentialDescriptor[];
  prfSalt: Uint8Array;
  challenge?: Uint8Array;
}): CredentialRequestOptions {
  const rpId = getExtensionRpId();
  return {
    publicKey: {
      ...(rpId ? { rpId } : {}),
      challenge: (params.challenge ?? crypto.getRandomValues(new Uint8Array(32))) as BufferSource,
      userVerification: "required",
      timeout: 60000,
      ...(params.allowCredentials
        ? { allowCredentials: params.allowCredentials }
        : {}),
      extensions: {
        prf: { eval: { first: params.prfSalt as unknown as BufferSource } }
      } as AuthenticationExtensionsClientInputs
    }
  };
}

export function buildPrfCreateOptions(params: {
  userId: Uint8Array;
  userName: string;
  displayName?: string;
  prfSalt: Uint8Array;
  challenge?: Uint8Array;
}): CredentialCreationOptions {
  const rpId = getExtensionRpId();
  return {
    publicKey: {
      challenge: (params.challenge ?? crypto.getRandomValues(new Uint8Array(32))) as BufferSource,
      rp: { name: "VaultKeepR", ...(rpId ? { id: rpId } : {}) },
      user: {
        id: params.userId as BufferSource,
        name: params.userName,
        displayName: params.displayName ?? "VaultKeepR"
      },
      pubKeyCredParams: [
        { type: "public-key", alg: -7 },
        { type: "public-key", alg: -257 }
      ],
      authenticatorSelection: {
        authenticatorAttachment: "platform",
        userVerification: "required",
        residentKey: "required"
      },
      attestation: "none",
      extensions: {
        prf: { eval: { first: params.prfSalt as unknown as BufferSource } }
      } as AuthenticationExtensionsClientInputs
    }
  };
}
