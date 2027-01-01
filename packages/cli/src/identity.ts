import { randomUUID } from "node:crypto";
import {
  decryptVault,
  deriveKeyFromPasswordArgon2,
  encryptVault,
  generateSaltArgon2,
  getHiddenWalletFromPassword,
  getHiddenWalletFromSecretKey,
  type EncryptedVault,
  type PairPayload
} from "@vaultkeepr/core";
import { readTextFileOrNull, writePrivateFileAtomic } from "./config";
import { stripTrailingSlashes } from "./text";
import "./argon2Setup";

/**
 * What the CLI needs to be a vault client: the vault password received from the
 * phone (never typed in the terminal), the account secret key when the phone
 * has one, and the sync parameters.
 *
 * The runtime object keeps those secrets in memory. `saveIdentity` never writes
 * them to `identity.json`: the file carries only metadata plus either an
 * opaque OS keychain reference or a passphrase-encrypted bundle (Argon2id +
 * XChaCha20-Poly1305).
 */
export interface PairedIdentity {
  version: 1;
  /** Owner EOA the pointer, the proofs and the sync payload key are keyed on, lowercase. */
  address: string;
  authType: "password" | "passkey";
  masterPassword: string;
  secretKey?: string;
  walletAddress?: string;
  licenseKey?: string;
  apiBase: string;
  deviceName: string;
  pairedAt: number;
}

export interface VaultAccount {
  address: string;
  signMessage(input: { message: string }): Promise<string>;
}

export type IdentityStorageKind = "os-keychain" | "passphrase";
export type IdentityStoragePreference = "auto" | "os-keychain" | "passphrase";
export type PassphrasePurpose = "unlock" | "create";
export type IdentityStorageErrorCode =
  | "invalid-identity"
  | "invalid-storage"
  | "keychain-unavailable"
  | "keychain-secret-missing"
  | "passphrase-required"
  | "passphrase-weak"
  | "passphrase-incorrect"
  | "passphrase-mismatch";

export class IdentityStorageError extends Error {
  readonly code: IdentityStorageErrorCode;

  constructor(code: IdentityStorageErrorCode, message: string) {
    super(message);
    this.name = "IdentityStorageError";
    this.code = code;
  }
}

/** OS credential store abstraction; tests inject an in-memory implementation. */
export interface IdentityKeychain {
  probe(): Promise<void>;
  get(account: string): Promise<string | null>;
  set(account: string, secret: string): Promise<void>;
  delete(account: string): Promise<boolean>;
}

export interface IdentityStoreOptions {
  /**
   * Keychain adapter. Omit to use the OS keychain; `null` means no keychain is
   * available and forces the passphrase-encrypted file mode.
   */
  keychain?: IdentityKeychain | null;
  /** Overrides VK_IDENTITY_STORAGE. */
  storage?: IdentityStoragePreference;
  /** Environment source; defaults to process.env. */
  env?: NodeJS.ProcessEnv;
  /** Pre-resolved identity passphrase (takes precedence over the env). */
  passphrase?: string;
  /**
   * Interactive prompt implementation. `create` must return a new passphrase
   * (the CLI asks twice); `unlock` asks for the existing one.
   */
  getPassphrase?: (purpose: PassphrasePurpose) => Promise<string>;
  /** Receives non-secret migration notices. */
  onNotice?: (message: string) => void;
}

export const IDENTITY_KEYCHAIN_SERVICE = "xyz.vaultkeepr.cli";
export const IDENTITY_PASSPHRASE_ENV = "VK_IDENTITY_PASSPHRASE";
export const IDENTITY_STORAGE_ENV = "VK_IDENTITY_STORAGE";
export const MIN_IDENTITY_PASSPHRASE_LENGTH = 8;

const ADDRESS_RE = /^0x[0-9a-f]{40}$/;
const KEYCHAIN_ACCOUNT_RE = /^[A-Za-z0-9._-]{8,128}$/;
const SALT_RE = /^[0-9a-f]{32}$/;
const NONCE_RE = /^[0-9a-f]{48}$/;
const COMMITMENT_RE = /^[0-9a-f]{64}$/;
const CIPHERTEXT_RE = /^(?:[0-9a-f]{2})+$/;
const INVALID_IDENTITY_MESSAGE = "invalid identity file: run `vaultkeepr pair` again";

interface StoredSecrets {
  version: 1;
  masterPassword: string;
  secretKey?: string;
  licenseKey?: string;
}

interface KeychainSecretStorage {
  kind: "os-keychain";
  version: 1;
  service: string;
  account: string;
}

interface PassphraseSecretStorage {
  kind: "passphrase";
  version: 1;
  kdf: "argon2id";
  salt: string;
  encrypted: {
    version: number;
    ciphertext: string;
    nonce: string;
    commitment: string;
  };
}

type SecretStorage = KeychainSecretStorage | PassphraseSecretStorage;

interface IdentityMetadata {
  address: string;
  authType: "password" | "passkey";
  walletAddress?: string;
  apiBase: string;
  deviceName: string;
  pairedAt: number;
}

interface SavedIdentityV2 extends IdentityMetadata {
  version: 2;
  secretStorage: SecretStorage;
}

class KeychainAccessError extends Error {
  constructor(readonly cause: unknown) {
    super(keychainErrorReason(cause));
    this.name = "KeychainAccessError";
  }
}

function keychainErrorReason(error: unknown): string {
  if (error instanceof Error) {
    const code = (error as Error & { code?: unknown }).code;
    return typeof code === "string" && code !== "" ? `${code}: ${error.message}` : error.message;
  }
  return String(error);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function bytesToHex(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString("hex");
}

function hexToBytes(hex: string): Uint8Array {
  return new Uint8Array(Buffer.from(hex, "hex"));
}

export function normalizeAddress(address: string): string {
  return address.trim().toLowerCase();
}

function validOptionalString(value: unknown): string | undefined {
  return typeof value === "string" && value !== "" ? value : undefined;
}

function invalidIdentity(): IdentityStorageError {
  return new IdentityStorageError("invalid-identity", INVALID_IDENTITY_MESSAGE);
}

/**
 * Turns the sealed `PairPayload` into the stored identity. The address is
 * derived from the account key, never read from the payload: it is what the
 * pointer and the sync payload are keyed on.
 */
export async function identityFromPairPayload(
  payload: PairPayload,
  options: { apiBase: string; deviceName: string; pairedAt?: number }
): Promise<PairedIdentity> {
  if (typeof payload.masterPassword !== "string" || payload.masterPassword === "") {
    throw new Error("pair payload without a vault master password");
  }
  const secretKey = validOptionalString(payload.secretKey);
  if (!secretKey && payload.authType === "passkey") {
    throw new Error(
      "pair payload without a secret key: a passkey account cannot be read in a terminal"
    );
  }
  const account = await accountForMaterial(payload.masterPassword, secretKey);
  return {
    version: 1,
    address: normalizeAddress(account.address),
    authType: payload.authType,
    masterPassword: payload.masterPassword,
    secretKey,
    walletAddress: validOptionalString(payload.walletAddress),
    licenseKey: validOptionalString(payload.licenseKey),
    apiBase: stripTrailingSlashes(options.apiBase),
    deviceName: options.deviceName,
    pairedAt: options.pairedAt ?? Date.now()
  };
}

/**
 * The account wallet for one key material pair. Secret key first, exactly like
 * the extension and the mobile clients (`getSyncHiddenWallet`): a stored secret
 * key is the identity, the password only unlocks it.
 */
async function accountForMaterial(
  masterPassword: string,
  secretKey: string | undefined
): Promise<VaultAccount> {
  if (secretKey) {
    return await getHiddenWalletFromSecretKey(secretKey);
  }
  return await getHiddenWalletFromPassword(masterPassword);
}

/** The signing account of a paired identity (proofs, pointer writes). */
export async function accountForIdentity(identity: PairedIdentity): Promise<VaultAccount> {
  return await accountForMaterial(identity.masterPassword, identity.secretKey);
}

/**
 * Key material sealing the sync payload and the local vault file: the secret
 * key when the account has one, the password otherwise (same rule as
 * `deriveSyncPayloadKey` in the extension and `ipfsSync.ts` on mobile).
 */
export function payloadKeyMaterial(identity: PairedIdentity): string {
  return identity.secretKey ?? identity.masterPassword;
}

function parseIdentityMetadata(data: Record<string, unknown>): IdentityMetadata {
  if (
    typeof data.address !== "string" ||
    !ADDRESS_RE.test(normalizeAddress(data.address)) ||
    (data.authType !== "password" && data.authType !== "passkey") ||
    typeof data.apiBase !== "string" ||
    data.apiBase === "" ||
    typeof data.pairedAt !== "number" ||
    !Number.isFinite(data.pairedAt)
  ) {
    throw invalidIdentity();
  }
  const walletAddress = validOptionalString(data.walletAddress);
  return {
    address: normalizeAddress(data.address),
    authType: data.authType,
    ...(walletAddress === undefined ? {} : { walletAddress }),
    apiBase: data.apiBase,
    deviceName: typeof data.deviceName === "string" && data.deviceName !== "" ? data.deviceName : "vaultkeepr",
    pairedAt: data.pairedAt
  };
}

function parseLegacyIdentityData(data: unknown): PairedIdentity {
  if (
    !isRecord(data) ||
    data.version !== 1 ||
    typeof data.masterPassword !== "string" ||
    data.masterPassword === ""
  ) {
    throw invalidIdentity();
  }
  const metadata = parseIdentityMetadata(data);
  const secretKey = validOptionalString(data.secretKey);
  const licenseKey = validOptionalString(data.licenseKey);
  return {
    version: 1,
    ...metadata,
    masterPassword: data.masterPassword,
    ...(secretKey === undefined ? {} : { secretKey }),
    ...(licenseKey === undefined ? {} : { licenseKey })
  };
}

function parseSecretStorage(value: unknown): SecretStorage {
  if (!isRecord(value) || value.version !== 1) throw invalidIdentity();
  if (value.kind === "os-keychain") {
    if (
      value.service !== IDENTITY_KEYCHAIN_SERVICE ||
      typeof value.account !== "string" ||
      !KEYCHAIN_ACCOUNT_RE.test(value.account)
    ) {
      throw invalidIdentity();
    }
    return {
      kind: "os-keychain",
      version: 1,
      service: value.service,
      account: value.account
    };
  }
  if (value.kind === "passphrase") {
    const encrypted = value.encrypted;
    if (
      value.kdf !== "argon2id" ||
      typeof value.salt !== "string" ||
      !SALT_RE.test(value.salt) ||
      !isRecord(encrypted) ||
      typeof encrypted.version !== "number" ||
      !Number.isInteger(encrypted.version) ||
      encrypted.version < 2 ||
      typeof encrypted.ciphertext !== "string" ||
      !CIPHERTEXT_RE.test(encrypted.ciphertext) ||
      typeof encrypted.nonce !== "string" ||
      !NONCE_RE.test(encrypted.nonce) ||
      typeof encrypted.commitment !== "string" ||
      !COMMITMENT_RE.test(encrypted.commitment)
    ) {
      throw invalidIdentity();
    }
    return {
      kind: "passphrase",
      version: 1,
      kdf: "argon2id",
      salt: value.salt,
      encrypted: {
        version: encrypted.version,
        ciphertext: encrypted.ciphertext,
        nonce: encrypted.nonce,
        commitment: encrypted.commitment
      }
    };
  }
  throw invalidIdentity();
}

function parseSavedIdentityV2(data: Record<string, unknown>): {
  metadata: IdentityMetadata;
  storage: SecretStorage;
} {
  // Plain secrets must never be accepted in a v2 file, even if a broken or
  // downgraded writer left them beside the protected storage descriptor.
  if ("masterPassword" in data || "secretKey" in data || "licenseKey" in data) {
    throw invalidIdentity();
  }
  if (data.version !== 2) throw invalidIdentity();
  return {
    metadata: parseIdentityMetadata(data),
    storage: parseSecretStorage(data.secretStorage)
  };
}

function storedSecretsFromIdentity(identity: PairedIdentity): StoredSecrets {
  if (typeof identity.masterPassword !== "string" || identity.masterPassword === "") {
    throw invalidIdentity();
  }
  const secretKey = validOptionalString(identity.secretKey);
  const licenseKey = validOptionalString(identity.licenseKey);
  return {
    version: 1,
    masterPassword: identity.masterPassword,
    ...(secretKey === undefined ? {} : { secretKey }),
    ...(licenseKey === undefined ? {} : { licenseKey })
  };
}

function parseStoredSecrets(raw: string): StoredSecrets {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw invalidIdentity();
  }
  if (
    !isRecord(parsed) ||
    parsed.version !== 1 ||
    typeof parsed.masterPassword !== "string" ||
    parsed.masterPassword === ""
  ) {
    throw invalidIdentity();
  }
  const secretKey = validOptionalString(parsed.secretKey);
  const licenseKey = validOptionalString(parsed.licenseKey);
  return {
    version: 1,
    masterPassword: parsed.masterPassword,
    ...(secretKey === undefined ? {} : { secretKey }),
    ...(licenseKey === undefined ? {} : { licenseKey })
  };
}

function hydrateIdentity(metadata: IdentityMetadata, secrets: StoredSecrets): PairedIdentity {
  return {
    version: 1,
    ...metadata,
    masterPassword: secrets.masterPassword,
    ...(secrets.secretKey === undefined ? {} : { secretKey: secrets.secretKey }),
    ...(secrets.licenseKey === undefined ? {} : { licenseKey: secrets.licenseKey })
  };
}

function metadataFromIdentity(identity: PairedIdentity): IdentityMetadata {
  const walletAddress = validOptionalString(identity.walletAddress);
  return {
    address: identity.address,
    authType: identity.authType,
    ...(walletAddress === undefined ? {} : { walletAddress }),
    apiBase: identity.apiBase,
    deviceName: identity.deviceName,
    pairedAt: identity.pairedAt
  };
}

function savedIdentityFile(
  identity: PairedIdentity,
  secretStorage: SecretStorage
): SavedIdentityV2 {
  return {
    version: 2,
    ...metadataFromIdentity(identity),
    secretStorage
  };
}

/**
 * OS credential store adapter: macOS Keychain, Windows Credential Manager,
 * Linux Secret Service. On Linux the backend is pinned to Secret Service so
 * credentials are persistent and never silently land in the reboot-volatile
 * kernel keyring.
 */
export function osIdentityKeychain(): IdentityKeychain {
  const entry = async (account: string) => {
    const { AsyncEntry } = await import("@napi-rs/keyring");
    return new AsyncEntry(IDENTITY_KEYCHAIN_SERVICE, account, {
      linux: { store: "secret-service" }
    });
  };
  return {
    async probe() {
      // A read of a missing item can look like success on some backends even
      // when no Secret Service is reachable. Exercise a real write/read/delete
      // on a throwaway item so pairing only commits to a working keychain.
      const account = `vaultkeepr-cli-probe-${randomUUID()}`;
      let probeEntry: Awaited<ReturnType<typeof entry>> | undefined;
      try {
        probeEntry = await entry(account);
        await probeEntry.setPassword("probe");
        const value = await probeEntry.getPassword();
        if (value !== "probe") {
          throw new Error("OS keychain probe read-back mismatch");
        }
      } finally {
        if (probeEntry !== undefined) {
          await probeEntry.deletePassword().catch(() => false);
        }
      }
    },
    async get(account) {
      return await (await entry(account)).getPassword();
    },
    async set(account, secret) {
      await (await entry(account)).setPassword(secret);
    },
    async delete(account) {
      return await (await entry(account)).deletePassword();
    }
  };
}

function storagePreference(options: IdentityStoreOptions): IdentityStoragePreference {
  const env = options.env ?? process.env;
  if (options.storage !== undefined) return options.storage;
  const raw = env[IDENTITY_STORAGE_ENV];
  const value = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  if (value === "" || value === "auto") return "auto";
  if (value === "os-keychain" || value === "passphrase") return value;
  throw new IdentityStorageError(
    "invalid-storage",
    `invalid ${IDENTITY_STORAGE_ENV}: expected "os-keychain" or "passphrase"`
  );
}

function keychainForPreference(
  options: IdentityStoreOptions,
  preference: IdentityStoragePreference
): IdentityKeychain | null {
  if (preference === "passphrase") return null;
  if (options.keychain !== undefined) return options.keychain;
  return osIdentityKeychain();
}

async function passphraseFromSource(
  options: IdentityStoreOptions,
  purpose: PassphrasePurpose
): Promise<string | null> {
  if (typeof options.passphrase === "string" && options.passphrase !== "") {
    return options.passphrase;
  }
  const env = options.env ?? process.env;
  const fromEnv = env[IDENTITY_PASSPHRASE_ENV];
  if (typeof fromEnv === "string" && fromEnv !== "") return fromEnv;
  if (options.getPassphrase) {
    const answer = await options.getPassphrase(purpose);
    if (typeof answer === "string" && answer !== "") return answer;
  }
  return null;
}

async function requirePassphrase(
  options: IdentityStoreOptions,
  purpose: PassphrasePurpose
): Promise<string> {
  const passphrase = await passphraseFromSource(options, purpose);
  if (passphrase === null) {
    throw new IdentityStorageError(
      "passphrase-required",
      `identity passphrase required: set ${IDENTITY_PASSPHRASE_ENV} for non-interactive use or run in a terminal`
    );
  }
  if (purpose === "create" && passphrase.length < MIN_IDENTITY_PASSPHRASE_LENGTH) {
    throw new IdentityStorageError(
      "passphrase-weak",
      `identity passphrase must be at least ${MIN_IDENTITY_PASSPHRASE_LENGTH} characters`
    );
  }
  return passphrase;
}

async function previousKeychainAccount(path: string): Promise<string | null> {
  const raw = await readTextFileOrNull(path);
  if (raw === null) return null;
  try {
    const data = JSON.parse(raw) as unknown;
    if (
      isRecord(data) &&
      data.version === 2 &&
      isRecord(data.secretStorage) &&
      data.secretStorage.kind === "os-keychain" &&
      typeof data.secretStorage.account === "string"
    ) {
      return data.secretStorage.account;
    }
  } catch {
    // An invalid/legacy file does not carry a keychain reference to clean up.
  }
  return null;
}

async function writeKeychainProtected(
  path: string,
  identity: PairedIdentity,
  keychain: IdentityKeychain,
  previousAccount: string | null
): Promise<void> {
  const account = `vaultkeepr-cli-${randomUUID()}`;
  const secret = JSON.stringify(storedSecretsFromIdentity(identity));
  try {
    await keychain.set(account, secret);
  } catch (error) {
    throw new KeychainAccessError(error);
  }
  const file = savedIdentityFile(identity, {
    kind: "os-keychain",
    version: 1,
    service: IDENTITY_KEYCHAIN_SERVICE,
    account
  });
  try {
    await writePrivateFileAtomic(path, `${JSON.stringify(file)}\n`);
  } catch (error) {
    // Never leave an orphan credential when the metadata write failed: the
    // previous identity file (if any) is still authoritative.
    await keychain.delete(account).catch(() => false);
    throw error;
  }
  if (previousAccount !== null && previousAccount !== account) {
    await keychain.delete(previousAccount).catch(() => false);
  }
}

async function encryptPassphraseBundle(
  identity: PairedIdentity,
  passphrase: string
): Promise<{ salt: string; encrypted: EncryptedVault }> {
  const secrets = JSON.stringify(storedSecretsFromIdentity(identity));
  const salt = generateSaltArgon2();
  const key = deriveKeyFromPasswordArgon2(passphrase, salt);
  try {
    const encrypted = encryptVault(secrets, key, { wipeKeyAfterUse: false });
    return { salt: bytesToHex(salt), encrypted };
  } finally {
    key.fill(0);
  }
}

async function writePassphraseProtected(
  path: string,
  identity: PairedIdentity,
  passphrase: string,
  previousAccount: string | null,
  keychainForCleanup: IdentityKeychain | null
): Promise<void> {
  const { salt, encrypted } = await encryptPassphraseBundle(identity, passphrase);
  const file = savedIdentityFile(identity, {
    kind: "passphrase",
    version: 1,
    kdf: "argon2id",
    salt,
    encrypted: {
      version: encrypted.version,
      ciphertext: encrypted.ciphertext,
      nonce: encrypted.nonce,
      commitment: encrypted.commitment ?? ""
    }
  });
  await writePrivateFileAtomic(path, `${JSON.stringify(file)}\n`);
  if (previousAccount !== null && keychainForCleanup !== null) {
    await keychainForCleanup.delete(previousAccount).catch(() => false);
  }
}

/**
 * Resolves and checks the storage mode before a pairing QR is shown, so a
 * headless machine without a passphrase fails early instead of after the
 * phone has already sent the vault. Returns options with the selected
 * keychain adapter or a freshly created passphrase.
 */
export async function prepareIdentityStorage(
  options: IdentityStoreOptions = {}
): Promise<IdentityStoreOptions> {
  const preference = storagePreference(options);
  const keychain = keychainForPreference(options, preference);
  if (keychain !== null) {
    try {
      await keychain.probe();
      return { ...options, storage: preference, keychain };
    } catch (error) {
      if (preference === "os-keychain") {
        throw keychainUnavailableError(error, true);
      }
    }
  } else if (preference === "os-keychain") {
    throw keychainUnavailableError(new Error("no keychain adapter configured"), true);
  }
  const passphrase = await requirePassphrase(options, "create");
  return { ...options, storage: "passphrase", keychain: null, passphrase };
}

function keychainUnavailableError(error: unknown, explicitKeychain: boolean): IdentityStorageError {
  const hint = explicitKeychain
    ? `unlock the OS keychain or use ${IDENTITY_STORAGE_ENV}=passphrase with ${IDENTITY_PASSPHRASE_ENV}`
    : `set ${IDENTITY_PASSPHRASE_ENV} to use the encrypted fallback or unlock the OS keychain`;
  return new IdentityStorageError(
    "keychain-unavailable",
    `OS keychain unavailable (${keychainErrorReason(error)}); ${hint}`
  );
}

/** Decrypts and validates the stored secrets bundle. */
async function unlockStoredSecrets(
  storage: SecretStorage,
  options: IdentityStoreOptions
): Promise<StoredSecrets> {
  if (storage.kind === "os-keychain") {
    const keychain =
      options.keychain !== undefined ? options.keychain : osIdentityKeychain();
    if (keychain === null) {
      throw keychainUnavailableError(new Error("no keychain adapter configured"), false);
    }
    let secret: string | null;
    try {
      secret = await keychain.get(storage.account);
    } catch (error) {
      throw keychainUnavailableError(error, false);
    }
    if (secret === null) {
      throw new IdentityStorageError(
        "keychain-secret-missing",
        "identity secrets not found in the OS keychain: run `vaultkeepr pair` again"
      );
    }
    return parseStoredSecrets(secret);
  }

  const passphrase = await passphraseFromSource(options, "unlock");
  if (passphrase === null) {
    throw new IdentityStorageError(
      "passphrase-required",
      `identity passphrase required: set ${IDENTITY_PASSPHRASE_ENV} for non-interactive use or run in a terminal`
    );
  }
  const key = deriveKeyFromPasswordArgon2(passphrase, hexToBytes(storage.salt));
  let plaintext: string | Uint8Array;
  try {
    plaintext = decryptVault(
      {
        version: storage.encrypted.version,
        ciphertext: storage.encrypted.ciphertext,
        nonce: storage.encrypted.nonce,
        commitment: storage.encrypted.commitment
      },
      key,
      { wipeKeyAfterUse: false }
    );
  } catch {
    throw new IdentityStorageError(
      "passphrase-incorrect",
      "identity passphrase incorrect (or the encrypted identity is corrupted)"
    );
  } finally {
    key.fill(0);
  }
  if (typeof plaintext !== "string") throw invalidIdentity();
  return parseStoredSecrets(plaintext);
}

/**
 * Legacy helper for plaintext v1 identity JSON. Stored files are v2 and must
 * be opened with {@link loadIdentity} (they carry no clear secret to parse).
 */
export function parseIdentity(json: string): PairedIdentity {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw invalidIdentity();
  }
  if (isRecord(parsed) && parsed.version === 2) {
    throw new IdentityStorageError(
      "invalid-identity",
      "identity file is protected: use loadIdentity() with its keychain or passphrase"
    );
  }
  return parseLegacyIdentityData(parsed);
}

/**
 * Writes the paired identity without ever placing the master password, the
 * account secret key or the license key in clear in the file. The OS keychain
 * is used when available; otherwise the secrets are sealed in `identity.json`
 * with Argon2id + XChaCha20-Poly1305 under an explicit identity passphrase.
 * Returns the protection actually used.
 */
export async function saveIdentity(
  path: string,
  identity: PairedIdentity,
  options: IdentityStoreOptions = {}
): Promise<IdentityStorageKind> {
  // Validate the in-memory secret fields before any external write.
  storedSecretsFromIdentity(identity);
  const preference = storagePreference(options);
  const previousAccount = await previousKeychainAccount(path);

  if (preference === "passphrase") {
    const passphrase = await requirePassphrase(options, "create");
    const cleanupKeychain =
      options.keychain !== undefined && options.keychain !== null ? options.keychain : null;
    await writePassphraseProtected(
      path,
      identity,
      passphrase,
      previousAccount,
      cleanupKeychain
    );
    return "passphrase";
  }

  const keychain = keychainForPreference(options, preference);
  if (keychain !== null) {
    try {
      await writeKeychainProtected(path, identity, keychain, previousAccount);
      return "os-keychain";
    } catch (error) {
      if (!(error instanceof KeychainAccessError)) throw error;
      if (preference === "os-keychain") {
        throw keychainUnavailableError(error.cause, true);
      }
      // Automatic mode: only an explicitly available passphrase (option, env
      // or interactive provider) may enable the encrypted fallback. There is
      // never a silent clear-text fallback.
      let passphrase: string;
      try {
        passphrase = await requirePassphrase(options, "create");
      } catch (passphraseError) {
        if (
          passphraseError instanceof IdentityStorageError &&
          passphraseError.code === "passphrase-required"
        ) {
          throw keychainUnavailableError(error.cause, false);
        }
        throw passphraseError;
      }
      await writePassphraseProtected(
        path,
        identity,
        passphrase,
        previousAccount,
        keychain
      );
      return "passphrase";
    }
  }

  if (preference === "os-keychain") {
    throw keychainUnavailableError(new Error("no keychain adapter configured"), true);
  }
  const passphrase = await requirePassphrase(options, "create");
  await writePassphraseProtected(path, identity, passphrase, previousAccount, null);
  return "passphrase";
}

/**
 * Loads the paired identity, or null when this machine was never paired.
 * Legacy plaintext v1 files are migrated in place on load: secrets move to the
 * selected protected storage and the clear values disappear atomically. If
 * that protection fails, the legacy file is left intact so vault access is
 * never lost.
 */
export async function loadIdentity(
  path: string,
  options: IdentityStoreOptions = {}
): Promise<PairedIdentity | null> {
  const raw = await readTextFileOrNull(path);
  if (raw === null) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw invalidIdentity();
  }
  if (isRecord(parsed) && parsed.version === 2) {
    const { metadata, storage } = parseSavedIdentityV2(parsed);
    const secrets = await unlockStoredSecrets(storage, options);
    return hydrateIdentity(metadata, secrets);
  }

  const legacy = parseLegacyIdentityData(parsed);
  const storageKind = await saveIdentity(path, legacy, options);
  options.onNotice?.(
    `vaultkeepr: migrated identity.json to ${storageKind === "os-keychain" ? "the OS keychain" : "passphrase-encrypted storage"}; clear secrets removed`
  );
  return legacy;
}
