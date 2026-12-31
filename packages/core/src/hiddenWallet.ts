import { keccak256, toHex, toBytes, bytesToHex, getAddress } from "viem";
import { argon2id } from "@noble/hashes/argon2.js";
import { privateKeyToAccount, type LocalAccount } from "viem/accounts";

const HW_ARGON2_OPTS = { t: 3, m: 65536, p: 4, dkLen: 32 };

const _hwCache = new Map<string, LocalAccount>();




type Argon2ProviderFn = (
input: Uint8Array,
salt: Uint8Array,
opts: {t: number;m: number;p: number;dkLen: number;})
=> Promise<Uint8Array> | Uint8Array;

/**
 * The provider is process-wide, not per module instance: a bundler can load
 * two copies of this file (extension background and popup, for instance) and a
 * derivation in one must see the provider registered by the other.
 */
type ProviderSlot = {
  provider: Argon2ProviderFn | null;
  waiters: Set<() => void>;
};

const PROVIDER_SLOT_KEY = "__vaultkeeprArgon2Provider";

function providerSlot(): ProviderSlot {
  const holder = globalThis as unknown as Record<string, ProviderSlot | undefined>;
  holder[PROVIDER_SLOT_KEY] ??= { provider: null, waiters: new Set() };
  return holder[PROVIDER_SLOT_KEY] as ProviderSlot;
}

/** How long a derivation waits for the platform provider before refusing. */
export const ARGON2_PROVIDER_TIMEOUT_MS = 20_000;
let _providerTimeoutMs = ARGON2_PROVIDER_TIMEOUT_MS;

/** Test only: shorten the wait so a refusal test does not sleep for the default. */
export function setArgon2ProviderTimeoutMs(ms: number): void {
  _providerTimeoutMs = ms;
}

/**
 * No provider was registered before the derivation deadline. Deriving here in
 * pure JavaScript is refused on purpose: it blocks the UI thread for seconds on
 * a phone, so the platform implementation has to be registered first.
 */
export class Argon2ProviderMissingError extends Error {
  constructor(timeoutMs: number) {
    super(
      `Argon2id derivation needs a provider and none was registered within ${timeoutMs} ms. ` +
        `Call setArgon2Provider() with the platform implementation (native module, WebView or hash-wasm) before deriving the hidden wallet.`
    );
    this.name = "Argon2ProviderMissingError";
  }
}

export function setArgon2Provider(fn: Argon2ProviderFn): void {
  if (typeof fn !== "function") {
    throw new TypeError("setArgon2Provider expects a function");
  }
  const slot = providerSlot();
  slot.provider = fn;
  for (const resolve of slot.waiters) resolve();
  slot.waiters.clear();
}

/**
 * Explicit provider for runtimes that accept the pure-JS Argon2id cost: node
 * CLI, extension popup, web tab. Mobile apps must register their WebView or
 * native implementation instead, because the JS one blocks the UI thread.
 * Nothing registers this automatically: a runtime with no provider refuses to
 * derive rather than freeze silently.
 */
export function createJsArgon2Provider(): Argon2ProviderFn {
  return (input, salt, opts) => argon2id(input, salt, opts);
}

export function hasArgon2Provider(): boolean {
  return providerSlot().provider !== null;
}

/** Test only: forget the registered provider so a later derivation waits again. */
export function clearArgon2Provider(): void {
  providerSlot().provider = null;
}

/**
 * Resolve once a provider is registered, or reject when the deadline passes.
 * The app registers its WebView/native implementation when the bridge is
 * ready, which can be after the first derivation request on a cold start, so a
 * derivation waits here instead of failing the launch.
 */
export function waitForArgon2Provider(timeoutMs: number = _providerTimeoutMs): Promise<void> {
  const slot = providerSlot();
  if (slot.provider) return Promise.resolve();
  return new Promise<void>((resolve, reject) => {
    const onProvider = () => {
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(() => {
      slot.waiters.delete(onProvider);
      reject(new Argon2ProviderMissingError(timeoutMs));
    }, timeoutMs);
    slot.waiters.add(onProvider);
  });
}

async function deriveWithProvider(inputBytes: Uint8Array, salt: Uint8Array): Promise<Uint8Array> {
  if (!providerSlot().provider) {
    await waitForArgon2Provider();
  }
  const provider = providerSlot().provider;
  if (!provider) {
    throw new Argon2ProviderMissingError(_providerTimeoutMs);
  }
  return await provider(inputBytes, salt, HW_ARGON2_OPTS);
}

function deriveHwSalt(secretKey: string): Uint8Array {
  const hash = keccak256(toHex(secretKey));
  return toBytes(hash).slice(0, 16);
}





export function getHiddenWalletLegacy(masterPassword: string, secretKey?: string): LocalAccount {
  const input = secretKey ? `${secretKey}:${masterPassword}` : masterPassword;
  const privateKey = keccak256(toHex(input));
  return privateKeyToAccount(privateKey);
}





async function _derivePrivateKey(masterPassword: string, secretKey?: string): Promise<`0x${string}`> {
  if (!secretKey) {
    const input = secretKey ? `${secretKey}:${masterPassword}` : masterPassword;
    return keccak256(toHex(input));
  }
  const salt = deriveHwSalt(secretKey);
  const input = `${secretKey}:${masterPassword}`;
  const inputBytes = new TextEncoder().encode(input);
  const derived = await deriveWithProvider(inputBytes, salt);
  return bytesToHex(derived) as `0x${string}`;
}







export async function getHiddenWalletPrivateKey(
masterPassword: string,
secretKey?: string)
: Promise<`0x${string}`> {
  return _derivePrivateKey(masterPassword, secretKey);
}



















export async function getHiddenWalletFromPassword(
masterPassword: string,
secretKey?: string)
: Promise<LocalAccount> {

  if (!secretKey) {
    return getHiddenWalletLegacy(masterPassword);
  }


  const cacheKey = keccak256(toHex(`${secretKey}:${masterPassword}:v2`));
  const cached = _hwCache.get(cacheKey);
  if (cached) return cached;

  const privateKey = await _derivePrivateKey(masterPassword, secretKey);
  const account = privateKeyToAccount(privateKey);


  _hwCache.set(cacheKey, account);
  return account;
}

export function localAccountFromPrivateKey(privateKeyHex: string): LocalAccount {
  return privateKeyToAccount(privateKeyHex as `0x${string}`);
}

export async function getHiddenWalletFromSecretKey(
secretKey: string)
: Promise<LocalAccount> {
  const cacheKey = keccak256(toHex(`${secretKey}:sk-only:v1`));
  const cached = _hwCache.get(cacheKey);
  if (cached) return cached;

  const privateKey = await getHiddenWalletPrivateKeyFromSecretKey(secretKey);
  const account = privateKeyToAccount(privateKey);
  _hwCache.set(cacheKey, account);
  return account;
}


export async function getHiddenWalletPrivateKeyFromSecretKey(
secretKey: string)
: Promise<`0x${string}`> {
  const salt = deriveHwSalt(secretKey);
  const inputBytes = new TextEncoder().encode(secretKey);
  const derived = await deriveWithProvider(inputBytes, salt);
  return bytesToHex(derived) as `0x${string}`;
}




export function clearHiddenWalletCache(): void {
  _hwCache.clear();
}



// Intended chain for the fragment contract: Base mainnet. Evidence: the only
// deployment broadcast in the repo is contracts/broadcast/Deploy.s.sol/8453,
// the relay route defaults to chainId 8453, packages/recovery pins
// FRAGMENT_CONTRACT_CHAIN_ID = base.id and every client hardcodes 8453.
// Base Sepolia (84532) only exists as a secondary relay option.
export const FRAGMENT_CHAIN_ID = 8453;

// Active VaultKeeperFragments v2 address on Base mainnet (chain 8453).
// Deployed on Base mainnet; see docs/fragment-contract-redeploy.md. All new
// writes, nonce reads and EIP-712 signatures target this address. The address
// actually used comes from the environment when set; this default applies only
// when no override is present. Checksummed form.
export const DEFAULT_FRAGMENT_CONTRACT_ADDRESS = "0x50CE009755bbb70FB88a0683DEe346CB32D2Db1E";

export interface FragmentDomainConfig {
  chainId: number;
  verifyingContract: string;
}

export interface FragmentDomain {
  name: "VaultKeeperFragments";
  version: "2";
  chainId: number;
  verifyingContract: `0x${string}`;
}

// EIP-712 domain for StoreFragmentMeta. verifyingContract is mandatory: the
// contract's OpenZeppelin EIP712 domain separator includes it, so a domain
// without it yields digests the contract rejects with InvalidSignature.
// The address is normalized (lowercased then checksummed) so environment
// values in any case are accepted.
export function getFragmentDomain(config: FragmentDomainConfig): FragmentDomain {
  return {
    name: "VaultKeeperFragments",
    version: "2",
    chainId: config.chainId,
    verifyingContract: getAddress(config.verifyingContract.toLowerCase())
  };
}

export const FRAGMENT_TYPES = {
  StoreFragmentMeta: [
  { name: "lookupIdHash", type: "bytes32" },
  { name: "encryptedPayload", type: "bytes" },
  { name: "owner", type: "address" },
  { name: "nonce", type: "uint256" }]

} as const;





// Normalizes a hex string to the `0x${string}` shape viem's typed-data
// encoding requires, without a cast: the template literal type carries the
// prefix guarantee.
function toHexPrefixed(value: string): `0x${string}` {
  return `0x${value.replace(/^0x/i, "")}`;
}

export async function signStoreFragmentMeta(
masterPassword: string,
lookupIdHash: string,
encryptedPayload: string,
nonce: bigint,
domain: FragmentDomain,
secretKey?: string)
: Promise<{signature: `0x${string}`;owner: `0x${string}`}> {
  const account = await getHiddenWalletFromPassword(masterPassword, secretKey);

  const message = {
    lookupIdHash: toHexPrefixed(lookupIdHash),
    encryptedPayload: toHexPrefixed(encryptedPayload),
    owner: account.address,
    nonce
  };

  const signature = await account.signTypedData({
    domain,
    types: FRAGMENT_TYPES,
    primaryType: "StoreFragmentMeta",
    message
  });

  return { signature, owner: account.address };
}




export async function signStoreFragmentMetaWithSigner(
signer: {
  signTypedData: (params: {
    domain: FragmentDomain;
    types: typeof FRAGMENT_TYPES;
    primaryType: "StoreFragmentMeta";
    message: {
      lookupIdHash: `0x${string}`;
      encryptedPayload: `0x${string}`;
      owner: `0x${string}`;
      nonce: bigint;
    };
  }) => Promise<`0x${string}`>;
  address: `0x${string}`;
},
lookupIdHash: string,
encryptedPayload: string,
nonce: bigint,
domain: FragmentDomain)
: Promise<{signature: `0x${string}`;owner: `0x${string}`}> {
  const message = {
    lookupIdHash: toHexPrefixed(lookupIdHash),
    encryptedPayload: toHexPrefixed(encryptedPayload),
    owner: signer.address,
    nonce
  };

  const signature = await signer.signTypedData({
    domain,
    types: FRAGMENT_TYPES,
    primaryType: "StoreFragmentMeta",
    message
  });

  return { signature, owner: signer.address };
}