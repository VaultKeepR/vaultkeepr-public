


import { describe, it, expect, vi, beforeEach } from "vitest";
import { installChromeMock } from "../helpers/chrome-mock";

const localStore = () => (chrome.storage.local as unknown as { _store: Record<string, unknown> })._store;

beforeEach(() => {
  installChromeMock();
  vi.resetModules();
});

describe("content-src/password-gen.ts", () => {
  it("addToGeneratedHistory does NOT persist passwords to chrome.storage.local (S10)", async () => {
    const { addToGeneratedHistory } = await import("../../content-src/password-gen");
    addToGeneratedHistory("abc123", 16);


    expect(localStore().vaultKeeperGeneratedPasswords).toBeUndefined();
  });

  it("addToGeneratedHistory is a no-op and never writes storage", async () => {
    const { addToGeneratedHistory } = await import("../../content-src/password-gen");
    localStore().vaultKeeperGeneratedPasswords = JSON.stringify([
    { password: "old", createdAt: 0, length: 12 }]
    );
    addToGeneratedHistory("newPass", 20);

    const stored = JSON.parse(
      localStore().vaultKeeperGeneratedPasswords as string
    );
    expect(stored.length).toBe(1);
    expect(stored[0].password).toBe("old");
  });
});