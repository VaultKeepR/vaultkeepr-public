import { chmod, open, readFile, readdir, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  IDENTITY_PASSPHRASE_ENV,
  IdentityStorageError,
  loadIdentity,
  prepareIdentityStorage,
  saveIdentity,
  type IdentityKeychain,
  type PairedIdentity
} from "../identity";
import { promptIdentityPassphrase } from "../identity-cli";
import { runList } from "../commands";
import type { Prompter } from "../prompts";
import { saveLocalVault } from "../vault-store";
import {
  captureIO,
  entry,
  fakeIdentity,
  fakeTransport,
  fakeVault,
  tempPaths
} from "./helpers";

class FakeKeychain implements IdentityKeychain {
  readonly secrets = new Map<string, string>();
  readonly deleted: string[] = [];
  failProbe: Error | null = null;
  failSet: Error | null = null;
  failGet: Error | null = null;

  async probe(): Promise<void> {
    if (this.failProbe) throw this.failProbe;
  }
  async get(account: string): Promise<string | null> {
    if (this.failGet) throw this.failGet;
    return this.secrets.get(account) ?? null;
  }
  async set(account: string, secret: string): Promise<void> {
    if (this.failSet) throw this.failSet;
    this.secrets.set(account, secret);
  }
  async delete(account: string): Promise<boolean> {
    this.deleted.push(account);
    return this.secrets.delete(account);
  }
}

const MASTER_PASSWORD = "legacy-master-password-9f3";
const LEGACY_ACCOUNT_MATERIAL = "fixture-account-material-4c71";
const LICENSE_KEY = "LICENSE-LEGACY-42";

function legacyIdentity(overrides: Partial<PairedIdentity> = {}): PairedIdentity {
  return fakeIdentity({
    masterPassword: MASTER_PASSWORD,
    secretKey: LEGACY_ACCOUNT_MATERIAL,
    walletAddress: "0x1111111111111111111111111111111111111111",
    licenseKey: LICENSE_KEY,
    ...overrides
  });
}

async function writeLegacy(path: string, identity: PairedIdentity): Promise<void> {
  await writeFile(path, `${JSON.stringify(identity)}\n`, { encoding: "utf8", mode: 0o600 });
  await chmod(path, 0o600);
}

function expectNoClearSecrets(content: string, identity: PairedIdentity): void {
  expect(content).not.toContain(identity.masterPassword);
  if (identity.secretKey) expect(content).not.toContain(identity.secretKey);
  if (identity.licenseKey) expect(content).not.toContain(identity.licenseKey);
  expect(content).not.toMatch(/"masterPassword"/);
  expect(content).not.toMatch(/"secretKey"/);
}

async function allFileContents(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const contents: string[] = [];
  for (const entry of entries) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) contents.push(...(await allFileContents(path)));
    else contents.push(await readFile(path, "utf8"));
  }
  return contents;
}

function expectStorageError(error: unknown, code: string): void {
  expect(error).toBeInstanceOf(IdentityStorageError);
  expect((error as IdentityStorageError).code).toBe(code);
}

describe("identity secret storage", () => {
  it("stores secrets in the OS keychain and never writes them to a file", async () => {
    const paths = await tempPaths();
    const identity = legacyIdentity();
    const keychain = new FakeKeychain();

    const kind = await saveIdentity(paths.identityPath, identity, { keychain, env: {} });
    expect(kind).toBe("os-keychain");

    expect((await stat(paths.dir)).mode & 0o777).toBe(0o700);
    const handle = await open(paths.identityPath, "r");
    let raw: string;
    try {
      expect((await handle.stat()).mode & 0o777).toBe(0o600);
      raw = await handle.readFile("utf8");
    } finally {
      await handle.close();
    }
    expectNoClearSecrets(raw, identity);
    for (const content of await allFileContents(paths.dir)) {
      expectNoClearSecrets(content, identity);
    }
    const saved = JSON.parse(raw) as { version: number; secretStorage: Record<string, unknown> };
    expect(saved.version).toBe(2);
    expect(saved.secretStorage.kind).toBe("os-keychain");
    expect(saved.secretStorage.account).toBe([...keychain.secrets.keys()][0]);

    const loaded = await loadIdentity(paths.identityPath, { keychain, env: {} });
    expect(loaded).toEqual(identity);
  });

  it("replaces the previous keychain item and never falls back when a keychain entry is missing or unreadable", async () => {
    const paths = await tempPaths();
    const keychain = new FakeKeychain();
    const first = legacyIdentity();
    const second = legacyIdentity({ masterPassword: "second-master-password-77" });

    await saveIdentity(paths.identityPath, first, { keychain, env: {} });
    const firstAccount = JSON.parse(await readFile(paths.identityPath, "utf8")).secretStorage
      .account as string;
    await saveIdentity(paths.identityPath, second, { keychain, env: {} });
    expect(keychain.secrets.size).toBe(1);
    expect(keychain.deleted).toContain(firstAccount);
    expect(await loadIdentity(paths.identityPath, { keychain, env: {} })).toEqual(second);

    const secondAccount = JSON.parse(await readFile(paths.identityPath, "utf8")).secretStorage
      .account as string;
    await keychain.delete(secondAccount);
    keychain.deleted.length = 0;
    const provider = vi.fn(async () => "should-never-be-called");
    await expect(
      loadIdentity(paths.identityPath, { keychain, env: {}, getPassphrase: provider })
    ).rejects.toMatchObject({ code: "keychain-secret-missing" });
    expect(provider).not.toHaveBeenCalled();

    const locked = new FakeKeychain();
    locked.failGet = Object.assign(new Error("keychain locked"), { code: "NoStorageAccess" });
    const lockedProvider = vi.fn(async () => "should-never-be-called");
    let failure: unknown;
    try {
      await loadIdentity(paths.identityPath, {
        keychain: locked,
        env: {},
        getPassphrase: lockedProvider
      });
    } catch (error) {
      failure = error;
    }
    expectStorageError(failure, "keychain-unavailable");
    expect(lockedProvider).not.toHaveBeenCalled();
  });

  it("migrates a legacy clear identity.json to the OS keychain automatically and removes clear values", async () => {
    const paths = await tempPaths();
    const identity = legacyIdentity();
    await writeLegacy(paths.identityPath, identity);
    const keychain = new FakeKeychain();
    const notices: string[] = [];

    const loaded = await loadIdentity(paths.identityPath, {
      keychain,
      env: {},
      onNotice: (message) => notices.push(message)
    });
    expect(loaded).toEqual(identity);
    expect(notices).toHaveLength(1);
    expect(notices[0]).toContain("migrated");
    expect(notices[0]).not.toContain(MASTER_PASSWORD);
    expect(notices[0]).not.toContain(LEGACY_ACCOUNT_MATERIAL);
    expect(keychain.secrets.size).toBe(1);

    const raw = await readFile(paths.identityPath, "utf8");
    expectNoClearSecrets(raw, identity);
    expect(JSON.parse(raw).version).toBe(2);
    expect(await readdir(paths.dir)).toEqual(["identity.json"]);

    const reloaded = await loadIdentity(paths.identityPath, { keychain, env: {} });
    expect(reloaded).toEqual(identity);
  });

  it("migrates a legacy identity.json to passphrase encryption with VK_IDENTITY_PASSPHRASE and without losing vault access", async () => {
    const paths = await tempPaths();
    const identity = legacyIdentity();
    await writeLegacy(paths.identityPath, identity);
    const env = { [IDENTITY_PASSPHRASE_ENV]: "headless-identity-passphrase-1" };
    const notices: string[] = [];

    const loaded = await loadIdentity(paths.identityPath, {
      keychain: null,
      env,
      onNotice: (message) => notices.push(message)
    });
    expect(loaded).toEqual(identity);
    expect(notices[0]).toContain("passphrase-encrypted");

    const raw = await readFile(paths.identityPath, "utf8");
    expectNoClearSecrets(raw, identity);
    const saved = JSON.parse(raw);
    expect(saved.version).toBe(2);
    expect(saved.secretStorage.kind).toBe("passphrase");
    expect(saved.secretStorage.kdf).toBe("argon2id");
    expect((await stat(paths.identityPath)).mode & 0o777).toBe(0o600);

    expect(await loadIdentity(paths.identityPath, { keychain: null, env })).toEqual(identity);
    await expect(
      loadIdentity(paths.identityPath, {
        keychain: null,
        env: { [IDENTITY_PASSPHRASE_ENV]: "wrong-headless-passphrase" }
      })
    ).rejects.toMatchObject({ code: "passphrase-incorrect" });
    await expect(loadIdentity(paths.identityPath, { keychain: null, env: {} })).rejects.toMatchObject({
      code: "passphrase-required"
    });
  });

  it("keeps the legacy file intact when headless migration has no passphrase, then migrates once provided", async () => {
    const paths = await tempPaths();
    const identity = legacyIdentity();
    await writeLegacy(paths.identityPath, identity);
    const before = await readFile(paths.identityPath, "utf8");
    const keychain = new FakeKeychain();
    keychain.failProbe = Object.assign(new Error("no secret service"), { code: "PlatformFailure" });
    keychain.failSet = keychain.failProbe;

    await expect(
      loadIdentity(paths.identityPath, { keychain, env: {}, storage: "auto" })
    ).rejects.toMatchObject({ code: "keychain-unavailable" });
    expect(await readFile(paths.identityPath, "utf8")).toBe(before);
    expect(keychain.secrets.size).toBe(0);

    const env = { [IDENTITY_PASSPHRASE_ENV]: "recovered-headless-passphrase" };
    const loaded = await loadIdentity(paths.identityPath, { keychain, env, storage: "auto" });
    expect(loaded).toEqual(identity);
    expectNoClearSecrets(await readFile(paths.identityPath, "utf8"), identity);
  });

  it("honours explicit storage modes and prepares the passphrase before pairing", async () => {
    const paths = await tempPaths();
    const identity = legacyIdentity();
    const keychain = new FakeKeychain();
    keychain.failProbe = Object.assign(new Error("locked"), { code: "NoStorageAccess" });
    const provider = vi.fn(async () => "prompted-identity-passphrase");
    const prepared = await prepareIdentityStorage({
      keychain,
      env: {},
      storage: "auto",
      getPassphrase: provider
    });
    expect(provider).toHaveBeenCalledWith("create");
    expect(prepared.keychain).toBeNull();
    expect(prepared.passphrase).toBe("prompted-identity-passphrase");
    expect(await saveIdentity(paths.identityPath, identity, prepared)).toBe("passphrase");
    expect(await loadIdentity(paths.identityPath, prepared)).toEqual(identity);

    const lockedKeychain = new FakeKeychain();
    lockedKeychain.failProbe = new Error("nope");
    await expect(
      prepareIdentityStorage({
        keychain: lockedKeychain,
        env: {},
        storage: "os-keychain",
        getPassphrase: vi.fn(async () => "unused-passphrase")
      })
    ).rejects.toMatchObject({ code: "keychain-unavailable" });

    const healthy = new FakeKeychain();
    const unused = vi.fn(async () => "unused-passphrase");
    const preparedKeychain = await prepareIdentityStorage({
      keychain: healthy,
      env: {},
      storage: "auto",
      getPassphrase: unused
    });
    expect(preparedKeychain.keychain).toBe(healthy);
    expect(unused).not.toHaveBeenCalled();
  });

  it("uses explicit passphrase storage when requested and rejects weak, missing or mismatched passphrases", async () => {
    const paths = await tempPaths();
    const identity = legacyIdentity();
    await expect(
      saveIdentity(paths.identityPath, identity, {
        keychain: null,
        env: { [IDENTITY_PASSPHRASE_ENV]: "short" }
      })
    ).rejects.toMatchObject({ code: "passphrase-weak" });
    await expect(readFile(paths.identityPath, "utf8")).rejects.toMatchObject({ code: "ENOENT" });

    const prompts: string[] = [];
    const answers = ["first-passphrase", "first-passphrase"];
    const prompter = {
      interactive: true,
      secret: async ({ message }: { message: string }) => {
        prompts.push(message);
        return answers.shift() ?? "";
      }
    } as unknown as Prompter;
    expect(await promptIdentityPassphrase(prompter, "create")).toBe("first-passphrase");
    expect(prompts).toHaveLength(2);

    let mismatchCalls = 0;
    const mismatchPrompter = {
      interactive: true,
      secret: async () => {
        mismatchCalls += 1;
        return mismatchCalls === 1 ? "first-passphrase" : "other-passphrase";
      }
    } as unknown as Prompter;
    await expect(promptIdentityPassphrase(mismatchPrompter, "create")).rejects.toMatchObject({
      code: "passphrase-mismatch"
    });

    const createProvider = vi.fn(async () => "prompt-created-passphrase");
    expect(
      await saveIdentity(paths.identityPath, identity, {
        keychain: null,
        storage: "passphrase",
        env: {},
        getPassphrase: createProvider
      })
    ).toBe("passphrase");
    expect(createProvider).toHaveBeenCalledWith("create");
    const unlockProvider = vi.fn(async () => "prompt-created-passphrase");
    expect(
      await loadIdentity(paths.identityPath, { env: {}, getPassphrase: unlockProvider })
    ).toEqual(identity);
    expect(unlockProvider).toHaveBeenCalledWith("unlock");
  });

  it("cleans up orphan keychain entries and preserves the legacy file when migration write fails", async () => {
    const paths = await tempPaths();
    const identity = legacyIdentity();
    await writeLegacy(paths.identityPath, identity);
    const before = await readFile(paths.identityPath, "utf8");
    const keychain = new FakeKeychain();
    keychain.failSet = Object.assign(new Error("keychain locked"), { code: "NoStorageAccess" });
    await expect(loadIdentity(paths.identityPath, { keychain, env: {} })).rejects.toMatchObject({
      code: "keychain-unavailable"
    });
    expect(await readFile(paths.identityPath, "utf8")).toBe(before);
    expect(keychain.secrets.size).toBe(0);

    const keychainForWriteFailure = new FakeKeychain();
    await chmod(paths.dir, 0o500);
    try {
      await expect(
        loadIdentity(paths.identityPath, { keychain: keychainForWriteFailure, env: {} })
      ).rejects.toMatchObject({ code: "EACCES" });
    } finally {
      await chmod(paths.dir, 0o700);
    }
    expect(await readFile(paths.identityPath, "utf8")).toBe(before);
    expect(keychainForWriteFailure.secrets.size).toBe(0);
    expect(await readdir(paths.dir)).toEqual(["identity.json"]);

    const migrated = await loadIdentity(paths.identityPath, {
      keychain: keychainForWriteFailure,
      env: {}
    });
    expect(migrated).toEqual(identity);
    expect(keychainForWriteFailure.secrets.size).toBe(1);
  });

  it("honours VK_IDENTITY_STORAGE=passphrase without touching the keychain", async () => {
    const paths = await tempPaths();
    const identity = legacyIdentity();
    const keychain = new FakeKeychain();
    const env = {
      VK_IDENTITY_STORAGE: "passphrase",
      VK_IDENTITY_PASSPHRASE: "forced-passphrase-mode"
    };
    expect(await saveIdentity(paths.identityPath, identity, { keychain, env })).toBe("passphrase");
    expect(keychain.secrets.size).toBe(0);
    expect(JSON.parse(await readFile(paths.identityPath, "utf8")).secretStorage.kind).toBe(
      "passphrase"
    );
    expect(keychain.deleted).toEqual([]);
    expect(await loadIdentity(paths.identityPath, { keychain, env })).toEqual(identity);
    expect(keychain.secrets.size).toBe(0);
  });

  it("refuses to fall back when VK_IDENTITY_STORAGE=os-keychain is explicit", async () => {
    const paths = await tempPaths();
    const keychain = new FakeKeychain();
    keychain.failSet = Object.assign(new Error("locked"), { code: "NoStorageAccess" });
    await expect(
      saveIdentity(paths.identityPath, legacyIdentity(), {
        keychain,
        env: {
          VK_IDENTITY_STORAGE: "os-keychain",
          VK_IDENTITY_PASSPHRASE: "must-not-be-used"
        }
      })
    ).rejects.toMatchObject({ code: "keychain-unavailable" });
    await expect(readFile(paths.identityPath, "utf8")).rejects.toMatchObject({ code: "ENOENT" });
  });

  it("lets a CLI command read a vault from an OS-keychain identity without prompting", async () => {
    const paths = await tempPaths();
    const keychain = new FakeKeychain();
    const identity = legacyIdentity();
    await saveIdentity(paths.identityPath, identity, { keychain, env: {} });
    await saveLocalVault(
      paths.vaultPath,
      identity,
      { vault: fakeVault([entry({ id: "gh-1", title: "GitHub", password: "gh-secret" })]), base: null },
      1
    );
    const io = captureIO();
    const code = await runList({
      paths,
      io,
      transport: fakeTransport(),
      offline: true,
      colors: false,
      identity: { keychain, env: {} }
    });
    expect(code).toBe(0);
    expect(io.outText.join("")).toContain("GitHub");
    expect(io.outText.join("")).not.toContain("gh-secret");
  });

  it("rejects clear secrets smuggled into a v2 identity file", async () => {
    const paths = await tempPaths();
    const file = {
      ...legacyIdentity(),
      version: 2,
      secretStorage: {
        kind: "passphrase",
        version: 1,
        kdf: "argon2id",
        salt: "00".repeat(16),
        encrypted: {
          version: 3,
          ciphertext: "aa",
          nonce: "00".repeat(24),
          commitment: "00".repeat(32)
        }
      }
    };
    await writeFile(paths.identityPath, JSON.stringify(file), "utf8");
    await expect(loadIdentity(paths.identityPath, { keychain: null, env: {} })).rejects.toMatchObject(
      { code: "invalid-identity" }
    );
  });
});
