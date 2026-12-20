/**
 * WebAuthn option builders for the extension's PRF passkey.
 *
 * Chromium maps an extension page's *omitted* RP ID to the canonical
 * `chrome-extension://<extension-id>` relying party (Chromium origins.md:
 * extension pages should leave the RP ID fields blank to accept the default).
 * Passing `chrome.runtime.id` explicitly, without the scheme, created a
 * different relying party and the credential vanished after an extension reload
 * or update. Create and get therefore leave the RP ID unset and rely on the
 * browser's canonical mapping.
 *
 * Unlock requests set `hints: ["client-device"]` so Chrome does not fall back
 * to the hybrid/QR flow when the local credential is missing; the app then
 * shows its own password fallback and re-enrollment guidance.
 *
 * Credential descriptors deliberately omit `transports`.
 */

export const PRF_SALT_TEXT = "VaultKeepR-PRF-Bootstrap";

export function buildPrfSalt(): Uint8Array {
  const salt = new Uint8Array(32);
  salt.set(new TextEncoder().encode(PRF_SALT_TEXT).slice(0, 32));
  return salt;
}

export function getExtensionId(): string | undefined {
  try {
    const id = typeof chrome !== "undefined" ? chrome.runtime?.id : undefined;
    return typeof id === "string" && id.length > 0 ? id : undefined;
  } catch {
    return undefined;
  }
}

/** Canonical relying party Chrome derives for this extension origin. */
export function getCanonicalExtensionRpId(): string | undefined {
  const id = getExtensionId();
  return id ? `chrome-extension://${id}` : undefined;
}

/** Backwards-compatible alias used by diagnostics; never sent to WebAuthn. */
export function getExtensionRpId(): string | undefined {
  return getCanonicalExtensionRpId();
}

export function getBuildSha(): string {
  try {
    return typeof __BUILD_SHA__ === "string" && __BUILD_SHA__
      ? __BUILD_SHA__
      : "dev";
  } catch {
    return "dev";
  }
}

export function formatCredentialPrefix(credentialId: string | undefined): string {
  const value = typeof credentialId === "string" ? credentialId.trim() : "";
  if (!value) return "none";
  return value.slice(0, 8);
}

/** Non-secret support line: extension id, canonical RP ID, credential prefix, build. */
export function buildPrfDiagnosticLine(params: {
  credentialId?: string;
  buildSha?: string;
}): string {
  const extId = getExtensionId() || "unknown";
  const rpId = getCanonicalExtensionRpId() || "unknown";
  const prefix = formatCredentialPrefix(params.credentialId);
  const sha = params.buildSha || getBuildSha();
  return `ext=${extId} rp=${rpId} cred=${prefix} build=${sha}`;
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
  const publicKey = {
    challenge: (params.challenge ?? crypto.getRandomValues(new Uint8Array(32))) as BufferSource,
    userVerification: "required",
    timeout: 60000,
    hints: ["client-device"],
    ...(params.allowCredentials
      ? { allowCredentials: params.allowCredentials }
      : {}),
    extensions: {
      prf: { eval: { first: params.prfSalt as unknown as BufferSource } }
    } as AuthenticationExtensionsClientInputs
  } as PublicKeyCredentialRequestOptions & { hints?: string[] };
  return { publicKey };
}

export function buildPrfCreateOptions(params: {
  userId: Uint8Array;
  userName: string;
  displayName?: string;
  prfSalt: Uint8Array;
  challenge?: Uint8Array;
}): CredentialCreationOptions {
  return {
    publicKey: {
      challenge: (params.challenge ?? crypto.getRandomValues(new Uint8Array(32))) as BufferSource,
      rp: { name: "VaultKeepR" },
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
