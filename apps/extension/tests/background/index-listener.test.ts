import { describe, it, expect, vi, beforeEach } from "vitest";
import { installChromeMock, resetChromeMock, type MockChrome } from "../helpers/chrome-mock.js";

let mock: MockChrome;

beforeEach(() => {
  mock = installChromeMock();
  resetChromeMock(mock);
});








describe("AA wallet address auto-derivation listener pattern", () => {
  function makeListener(mockGetHiddenWallet: any, getStoredSecretKey: any) {
    return async (
    changes: Record<string, {newValue: any;}>,
    area: string) =>
    {
      if (area !== "session") return;
      if (!changes.vaultKeeperCachedPassword?.newValue) return;
      const pwd = changes.vaultKeeperCachedPassword.newValue;
      if (typeof pwd !== "string") return;
      const sk = await getStoredSecretKey();
      const hw = await mockGetHiddenWallet(pwd, sk || undefined);
      if (hw?.address) {
        await Promise.all([
        chrome.storage.session.set({ vaultKeeperWalletAddress: hw.address }),
        chrome.storage.local.set({ vaultKeeperWalletAddress: { address: hw.address } })]
        );
      }
    };
  }

  it("derives wallet address and writes to BOTH session and local storage", async () => {
    const mockGetHiddenWallet = vi.fn().mockResolvedValue({ address: "0xDEAD" });
    const mockGetStoredSecretKey = vi.fn().mockResolvedValue("fake-sk");
    const listener = makeListener(mockGetHiddenWallet, mockGetStoredSecretKey);

    await listener(
      { vaultKeeperCachedPassword: { newValue: "my-pwd" } },
      "session"
    );

    expect(mockGetHiddenWallet).toHaveBeenCalledWith("my-pwd", "fake-sk");

    expect(mock.storage.session._store.vaultKeeperWalletAddress).toBe("0xDEAD");

    expect(mock.storage.local._store.vaultKeeperWalletAddress).toEqual({ address: "0xDEAD" });
  });

  it("uses undefined for secretKey when getStoredSecretKey returns null", async () => {
    const mockGetHiddenWallet = vi.fn().mockResolvedValue({ address: "0xCAFE" });
    const mockGetStoredSecretKey = vi.fn().mockResolvedValue(null);
    const listener = makeListener(mockGetHiddenWallet, mockGetStoredSecretKey);

    await listener(
      { vaultKeeperCachedPassword: { newValue: "my-pwd" } },
      "session"
    );

    expect(mockGetHiddenWallet).toHaveBeenCalledWith("my-pwd", undefined);
    expect(mock.storage.session._store.vaultKeeperWalletAddress).toBe("0xCAFE");
    expect(mock.storage.local._store.vaultKeeperWalletAddress).toEqual({ address: "0xCAFE" });
  });

  it("does not write anything for non-session storage changes", async () => {
    const mockGetHiddenWallet = vi.fn();
    const mockGetStoredSecretKey = vi.fn();
    const listener = makeListener(mockGetHiddenWallet, mockGetStoredSecretKey);

    await listener(
      { vaultKeeperCachedPassword: { newValue: "my-pwd" } },
      "local"
    );

    expect(mockGetHiddenWallet).not.toHaveBeenCalled();
    expect(mock.storage.session._store.vaultKeeperWalletAddress).toBeUndefined();
    expect(mock.storage.local._store.vaultKeeperWalletAddress).toBeUndefined();
  });

  it("does not write anything when password is not a string", async () => {
    const mockGetHiddenWallet = vi.fn();
    const mockGetStoredSecretKey = vi.fn();
    const listener = makeListener(mockGetHiddenWallet, mockGetStoredSecretKey);

    await listener(
      { vaultKeeperCachedPassword: { newValue: 12345 } },
      "session"
    );

    expect(mockGetHiddenWallet).not.toHaveBeenCalled();
    expect(mock.storage.session._store.vaultKeeperWalletAddress).toBeUndefined();
    expect(mock.storage.local._store.vaultKeeperWalletAddress).toBeUndefined();
  });

  it("does not write anything when newValue is null", async () => {
    const mockGetHiddenWallet = vi.fn();
    const mockGetStoredSecretKey = vi.fn();
    const listener = makeListener(mockGetHiddenWallet, mockGetStoredSecretKey);

    await listener(
      { vaultKeeperCachedPassword: { newValue: null } },
      "session"
    );

    expect(mockGetHiddenWallet).not.toHaveBeenCalled();
    expect(mock.storage.session._store.vaultKeeperWalletAddress).toBeUndefined();
    expect(mock.storage.local._store.vaultKeeperWalletAddress).toBeUndefined();
  });

  it("does not write anything when derivation returns no address", async () => {
    const mockGetHiddenWallet = vi.fn().mockResolvedValue({ address: undefined });
    const mockGetStoredSecretKey = vi.fn().mockResolvedValue("sk");
    const listener = makeListener(mockGetHiddenWallet, mockGetStoredSecretKey);

    await listener(
      { vaultKeeperCachedPassword: { newValue: "my-pwd" } },
      "session"
    );

    expect(mockGetHiddenWallet).toHaveBeenCalled();
    expect(mock.storage.session._store.vaultKeeperWalletAddress).toBeUndefined();
    expect(mock.storage.local._store.vaultKeeperWalletAddress).toBeUndefined();
  });

  it("does not write anything when vaultKeeperCachedPassword is absent from changes", async () => {
    const mockGetHiddenWallet = vi.fn();
    const mockGetStoredSecretKey = vi.fn();
    const listener = makeListener(mockGetHiddenWallet, mockGetStoredSecretKey);

    await listener(
      { vaultKeeperCachedSignature: { newValue: "sig" } },
      "session"
    );

    expect(mockGetHiddenWallet).not.toHaveBeenCalled();
    expect(mock.storage.session._store.vaultKeeperWalletAddress).toBeUndefined();
    expect(mock.storage.local._store.vaultKeeperWalletAddress).toBeUndefined();
  });

  it("same password + same secretKey = same address (deterministic)", async () => {
    const mockGetHiddenWallet = vi.fn().mockResolvedValue({ address: "0xSAME" });
    const mockGetStoredSecretKey = vi.fn().mockResolvedValue("same-sk");
    const listener = makeListener(mockGetHiddenWallet, mockGetStoredSecretKey);


    await listener(
      { vaultKeeperCachedPassword: { newValue: "my-pwd" } },
      "session"
    );
    const addr1 = mock.storage.local._store.vaultKeeperWalletAddress;


    await listener(
      { vaultKeeperCachedPassword: { newValue: "my-pwd" } },
      "session"
    );
    const addr2 = mock.storage.local._store.vaultKeeperWalletAddress;

    expect(addr1).toEqual(addr2);
    expect(addr1).toEqual({ address: "0xSAME" });
  });
});