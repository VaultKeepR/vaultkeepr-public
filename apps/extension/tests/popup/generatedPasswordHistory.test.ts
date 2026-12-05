import { describe, it, expect, beforeEach } from "vitest";
import { installChromeMock, resetChromeMock, type MockChrome } from "../helpers/chrome-mock";

let mock: MockChrome;

beforeEach(() => {
  mock = installChromeMock();
  resetChromeMock(mock);
});

describe("generatedPasswordHistory.ts", () => {
  it("adds a password to history", async () => {
    const { addToGeneratedHistory, getGeneratedHistory } = await import("../../popup-src/src/lib/generatedPasswordHistory");
    await addToGeneratedHistory("Passw0rd!", 20, ["lower", "upper", "digits"], "test-id");
    const history = await getGeneratedHistory("test-id");
    expect(history).toHaveLength(1);
    expect(history[0].password).toBe("Passw0rd!");
    expect(history[0].length).toBe(20);
    expect(history[0].charsets).toEqual(["lower", "upper", "digits"]);
    expect(history[0].createdAt).toBeGreaterThan(0);
  });

  it("prepends newest entries first", async () => {
    const { addToGeneratedHistory, getGeneratedHistory } = await import("../../popup-src/src/lib/generatedPasswordHistory");
    await addToGeneratedHistory("First", 10, [], "id1");
    await addToGeneratedHistory("Second", 12, [], "id1");
    const history = await getGeneratedHistory("id1");
    expect(history[0].password).toBe("Second");
    expect(history[1].password).toBe("First");
  });

  it("limits to 50 entries", async () => {
    const { addToGeneratedHistory, getGeneratedHistory } = await import("../../popup-src/src/lib/generatedPasswordHistory");
    for (let i = 0; i < 55; i++) {
      await addToGeneratedHistory(`Pass${i}`, 8, [], "limit-id");
    }
    const history = await getGeneratedHistory("limit-id");
    expect(history).toHaveLength(50);
    expect(history[0].password).toBe("Pass54");
  });

  it("returns empty array when no history exists", async () => {
    const { getGeneratedHistory } = await import("../../popup-src/src/lib/generatedPasswordHistory");
    const history = await getGeneratedHistory("nonexistent");
    expect(history).toEqual([]);
  });

  it("scopes by identifier", async () => {
    const { addToGeneratedHistory, getGeneratedHistory } = await import("../../popup-src/src/lib/generatedPasswordHistory");
    await addToGeneratedHistory("PassA", 8, [], "scope-a");
    await addToGeneratedHistory("PassB", 8, [], "scope-b");
    expect((await getGeneratedHistory("scope-a")).map((p) => p.password)).toEqual(["PassA"]);
    expect((await getGeneratedHistory("scope-b")).map((p) => p.password)).toEqual(["PassB"]);
  });

  it("clears history for an identifier", async () => {
    const { addToGeneratedHistory, clearGeneratedHistory, getGeneratedHistory } = await import("../../popup-src/src/lib/generatedPasswordHistory");
    await addToGeneratedHistory("Pass", 8, [], "clear-id");
    expect(await getGeneratedHistory("clear-id")).toHaveLength(1);
    await clearGeneratedHistory("clear-id");
    expect(await getGeneratedHistory("clear-id")).toEqual([]);
  });

  it("cleans up legacy global key", async () => {

    await mock.storage.local.set({ vaultKeeperGeneratedPasswords: "legacy-data" });
    const { cleanupLegacyHistory, getGeneratedHistory } = await import("../../popup-src/src/lib/generatedPasswordHistory");
    await cleanupLegacyHistory();
    const result = await mock.storage.local.get("vaultKeeperGeneratedPasswords");
    expect(result["vaultKeeperGeneratedPasswords"]).toBeUndefined();
  });

  it("handles corrupted JSON in storage gracefully", async () => {
    const { getGeneratedHistory } = await import("../../popup-src/src/lib/generatedPasswordHistory");

    await mock.storage.local.set({
      vaultKeeperGeneratedPasswords_guest: "not-json"
    });
    const history = await getGeneratedHistory();
    expect(history).toEqual([]);
  });
});