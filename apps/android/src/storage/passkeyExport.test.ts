import { describe, expect, it } from "vitest";

import { passkeyCredentialFromEntry, passkeysFromVault, userHandleOf } from "./passkeyExport";

// Match the extension's PasskeyEntry shape (apps/extension/background-src/messaging/passkey.js).
function passkeyEntry(overrides: Record<string, unknown> = {}) {
  return {
    id: "entry-1",
    type: "passkey" as const,
    rpId: "example.com",
    rpName: "Example",
    userName: "alice@example.com",
    userDisplayName: "Alice",
    userId: "dXNlci1pZA", // base64url of "user-id"
    credentialId: "Y3JlZC1pZA",
    privateKeyHex: "3077",
    publicKeyHex: "3059",
    algorithm: -7,
    counter: 5,
    createdAt: "2026-01-01T00:00:00.000Z",
    transports: ["internal"],
    url: "example.com",
    folder: "passkeys" as const,
    username: "alice@example.com",
    password: "",
    ...overrides
  };
}

describe("userHandleOf", () => {
  it("re-encodes a base64url userId unchanged", () => {
    expect(userHandleOf("dXNlci1pZA")).toBe("dXNlci1pZA");
  });

  it("round-trips arbitrary bytes through the same alphabet", () => {
    // "hé" as UTF-8 bytes (68 C3 A9), re-encoded with the base64url alphabet
    expect(userHandleOf("hé")).toBe(passkeyCredentialFromEntry({ id: "e9", userId: "hé" }).userHandle);
    expect(userHandleOf("hé")).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  it("handles empty userId", () => {
    expect(userHandleOf("")).toBe("");
  });
});

describe("passkeyCredentialFromEntry", () => {
  it("maps the extension entry to the credential-provider payload", () => {
    const c = passkeyCredentialFromEntry(passkeyEntry());
    expect(c.rpId).toBe("example.com");
    expect(c.userHandle).toBe("dXNlci1pZA");
    expect(c.credentialId).toBe("Y3JlZC1pZA");
    expect(c.counter).toBe(5);
    expect(c.userName).toBe("alice@example.com");
    expect(c.userDisplayName).toBe("Alice");
    expect(c.privateKeyHex).toBe("3077");
  });

  it("defaults missing optional fields", () => {
    const c = passkeyCredentialFromEntry({ id: "e2" });
    expect(c.rpId).toBe("");
    expect(c.userHandle).toBe("");
    expect(c.counter).toBe(0);
    expect(c.userName).toBe("");
  });

  it("falls back to username for displayName and userName", () => {
    const c = passkeyCredentialFromEntry({ id: "e3", username: "bob@x.io", userName: "bob@x.io" });
    expect(c.userName).toBe("bob@x.io");
    expect(c.userDisplayName).toBe("bob@x.io");
  });
});

describe("passkeysFromVault", () => {
  it("keeps only passkey entries", () => {
    const out = passkeysFromVault([
      passkeyEntry(),
      { id: "pw-1", type: "password", username: "bob", password: "s3cret", url: "https://b.co" },
      passkeyEntry({ id: "e4", rpId: "other.dev", userId: "aGk" })
    ]);
    expect(out).toHaveLength(2);
    expect(out[0].rpId).toBe("example.com");
    expect(out[1].rpId).toBe("other.dev");
    expect(out[1].userHandle).toBe("aGk");
  });

  it("returns [] for a vault without passkeys", () => {
    expect(passkeysFromVault([])).toEqual([]);
  });
});
