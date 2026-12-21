import {
  createEmptyVault,
  createVaultPayload,
  decryptFromPair,
  decryptVault,
  deriveKeyFromPasswordArgon2,
  derivePairSecret,
  encryptVault,
  generateSaltArgon2,
  parsePairPayload,
  openVaultPayloadMasterKey,
  parseVault,
  serializeVault,
  type PairKeypair,
  type Vault,
  type VaultPayload
} from "@vaultkeepr/core";
import { privateKeyToAccount, type LocalAccount } from "viem/accounts";
import { bytesToHex, hexToBytes } from "@noble/hashes/utils.js";
import { deriveWebLocalIdentityAccount, generateVaultSecretKey } from "./webLocalIdentity";

export interface CreateResult {
  payloadJson: string;
  vault: Vault;
  masterKey: Uint8Array;
  address: string;
  kdfSaltHex: string;
  secretKey: string;
}

export interface PairImportResult {
  vault: Vault;
  payloadJson: string;
  masterKey: Uint8Array;
  kdfSaltHex: string;
  pairWalletAddress: string | null;
}

export interface SealedVault {
  payloadJson: string;
  masterKey: Uint8Array;
  kdfSaltHex: string;
}

function ownerAccountFromPrivateKey(privateKeyBytes: Uint8Array): LocalAccount {
  return privateKeyToAccount(`0x${bytesToHex(privateKeyBytes)}`);
}

export async function createVaultWithPassword(password: string): Promise<CreateResult> {
  const secretKey = generateVaultSecretKey();
  const identityAccount = await deriveWebLocalIdentityAccount(password, secretKey);
  const vault: Vault = { ...createEmptyVault(), secretKey };
  const kdfSalt = generateSaltArgon2();
  const privateKeyBytes = deriveKeyFromPasswordArgon2(password, kdfSalt);
  const envelopeOwner = ownerAccountFromPrivateKey(privateKeyBytes);
  const vaultJson = serializeVault(vault);
  const { payload, masterKey } = createVaultPayload(vaultJson, envelopeOwner.publicKey);
  return {
    payloadJson: JSON.stringify(payload),
    vault,
    masterKey,
    address: identityAccount.address,
    kdfSaltHex: bytesToHex(kdfSalt),
    secretKey
  };
}

export async function unlockVaultWithPassword(
  payloadJson: string,
  password: string,
  kdfSaltHex: string
): Promise<{ vault: Vault; masterKey: Uint8Array }> {
  const payload = JSON.parse(payloadJson) as VaultPayload;
  const privateKeyBytes = deriveKeyFromPasswordArgon2(password, hexToBytes(kdfSaltHex));
  // One dispatch for both constructions: a v5 payload carries a hybrid
  // envelope, everything older carries the secp256k1 one. The password-derived
  // material is the trust anchor in both cases.
  const masterKey = openVaultPayloadMasterKey(payload, {
    secp256k1PrivateKeyHex: bytesToHex(privateKeyBytes),
    hybridMasterMaterial: privateKeyBytes
  });
  const vaultJson = decryptVault(
    {
      ciphertext: payload.ciphertext,
      nonce: payload.nonce,
      commitment: payload.commitment,
      version: payload.version
    },
    masterKey,
    { wipeKeyAfterUse: false }
  ) as string;
  const vault = parseVault(vaultJson);
  return { vault, masterKey };
}

export async function importVaultFromPair(
  keypair: PairKeypair,
  encryptedPayload: string,
  sourcePublicKeyHex: string,
  overrideVault?: Vault
): Promise<PairImportResult> {
  const secret = derivePairSecret(keypair.privateKey, sourcePublicKeyHex);
  const json = decryptFromPair(encryptedPayload, secret);
  const pairPayload = parsePairPayload(json);
  const baseVault = overrideVault ?? parseVault(JSON.stringify(pairPayload.vault));
  // The sender's sync key travels beside the vault in the pair payload; seal it inside the vault here
  // as well, so this device writes and reads the same Argon2(secretKey, salt) payloads as the sender.
  const receivedVault = pairPayload.secretKey && !baseVault.secretKey
    ? { ...baseVault, secretKey: pairPayload.secretKey }
    : baseVault;
  const kdfSalt = generateSaltArgon2();
  const privateKeyBytes = deriveKeyFromPasswordArgon2(pairPayload.masterPassword, kdfSalt);
  const owner = ownerAccountFromPrivateKey(privateKeyBytes);
  const pub = owner.publicKey.replace(/^0x/, "");
  const { payload, masterKey } = createVaultPayload(serializeVault(receivedVault), pub);
  return {
    vault: receivedVault,
    payloadJson: JSON.stringify(payload),
    masterKey,
    kdfSaltHex: bytesToHex(kdfSalt),
    pairWalletAddress: pairPayload.walletAddress ?? null
  };
}

/**
 * Seals an existing vault under a password, exactly as pairing and creation do, so a joined account
 * is unlocked from now on like any other vault on this device. Same envelope construction as
 * createVaultWithPassword: the password-derived key owns the master key.
 */
export async function sealVaultWithPassword(vault: Vault, password: string): Promise<SealedVault> {
  const kdfSalt = generateSaltArgon2();
  const privateKeyBytes = deriveKeyFromPasswordArgon2(password, kdfSalt);
  const owner = ownerAccountFromPrivateKey(privateKeyBytes);
  const { payload, masterKey } = createVaultPayload(serializeVault(vault), owner.publicKey.replace(/^0x/, ""));
  return { payloadJson: JSON.stringify(payload), masterKey, kdfSaltHex: bytesToHex(kdfSalt) };
}

export function reEncryptVault(vault: Vault, masterKey: Uint8Array, current: VaultPayload): VaultPayload {
  const encrypted = encryptVault(serializeVault(vault), masterKey, { wipeKeyAfterUse: false });
  return { ...current, ciphertext: encrypted.ciphertext, nonce: encrypted.nonce };
}