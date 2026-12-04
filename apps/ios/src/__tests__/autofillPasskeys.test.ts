import { beforeEach, describe, expect, it, vi } from "vitest";
import { NativeModules } from "react-native";

import { exportCredentialsToAutofill } from "../storage/autofillStorage";
import type { Vault } from "@vaultkeepr/core";

/**
 * Passkey autofill export (entry -> app group payload).
 *
 * The payload is the single array consumed by CredentialIdentityStoreModule.m:
 * password items keep their existing shape, passkey items carry type "passkey"
 * + credentialId / userHandle / privateKeyHex so the module can register
 * ASPasskeyCredentialIdentity identities and the extension can sign assertions.
 *
 * Not testable here (Swift, device only): authData encoding, ES256 signing,
 * PKCS8 import, counter persistence, ASPasskeyAssertionCredential completion.
 */

const saveCredentialIdentities = vi.fn().mockResolvedValue(true);
(NativeModules as any).CredentialIdentityStoreModule = { saveCredentialIdentities };

function vaultWith(entries: any[]): Vault {
  return { version: 2, createdAt: "2026-01-01T00:00:00Z", entries, folders: [] } as unknown as Vault;
}

const PASSKEY_ENTRY = {
  id: "pk1",
  type: "passkey",
  rpId: "example.com",
  rpName: "Example",
  userName: "jdoe@example.com",
  userDisplayName: "J. Doe",
  userId: "dXNlci1oYW5kbGU", // base64url, decode -> "user-handle"
  credentialId: "Y3JlZC1pZA", // base64url
  privateKeyHex: "308141020100301306072a8648ce3d020106082a8648ce3d0301070421",
  publicKeyHex: "aabb",
  algorithm: -7,
  counter: 0,
  createdAt: "2026-01-01T00:00:00Z",
  transports: ["internal"],
  url: "example.com",
  folder: "passkeys",
  username: "jdoe@example.com",
  password: "",
};

beforeEach(() => {
  saveCredentialIdentities.mockClear();
});

describe("exportCredentialsToAutofill passkeys", () => {
  it("maps a passkey entry to the passkey payload item", async () => {
    await exportCredentialsToAutofill(vaultWith([PASSKEY_ENTRY]));
    expect(saveCredentialIdentities).toHaveBeenCalledTimes(1);
    const payload = saveCredentialIdentities.mock.calls[0][0];
    expect(payload).toHaveLength(1);
    const item = payload[0];
    expect(item.type).toBe("passkey");
    expect(item.serviceIdentifier).toBe("example.com");
    expect(item.user).toBe("jdoe@example.com");
    expect(item.recordIdentifier).toBe("vk-pk-Y3JlZC1pZA");
    expect(item.rpId).toBe("example.com");
    expect(item.credentialId).toBe(PASSKEY_ENTRY.credentialId);
    expect(item.userHandle).toBe(PASSKEY_ENTRY.userId);
    expect(item.privateKeyHex).toBe(PASSKEY_ENTRY.privateKeyHex);
    // pas de fuite de champs inutiles dans le payload
    expect(item.password).toBeUndefined();
  });

  it("keeps password items unchanged and combines with passkeys", async () => {
    await exportCredentialsToAutofill(vaultWith([
      { id: "e1", url: "https://example.com", username: "u", password: "p" },
      PASSKEY_ENTRY,
    ]));
    const payload = saveCredentialIdentities.mock.calls[0][0];
    expect(payload).toHaveLength(2);
    const pw = payload[0];
    expect(pw.password).toBe("p");
    expect(pw.serviceIdentifier).toBe("example.com");
    expect(payload[1].type).toBe("passkey");
  });

  it("drops malformed passkey entries (missing key material)", async () => {
    await exportCredentialsToAutofill(vaultWith([
      { ...PASSKEY_ENTRY, id: "bad", privateKeyHex: "" },
      PASSKEY_ENTRY,
    ]));
    const payload = saveCredentialIdentities.mock.calls[0][0];
    expect(payload).toHaveLength(1);
    expect(payload[0].recordIdentifier).toBe("vk-pk-Y3JlZC1pZA");
  });

  it("clears everything when the vault has no entries", async () => {
    await exportCredentialsToAutofill(vaultWith([]));
    expect(saveCredentialIdentities).toHaveBeenCalledWith([]);
  });

  it("still exports when only passkeys exist (no passwords)", async () => {
    await exportCredentialsToAutofill(vaultWith([PASSKEY_ENTRY]));
    const payload = saveCredentialIdentities.mock.calls[0][0];
    expect(payload).toHaveLength(1);
    expect(payload[0].type).toBe("passkey");
  });
});
