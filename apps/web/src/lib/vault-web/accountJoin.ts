import { decideEncryptedImport, getHiddenWalletFromSecretKey, type Vault } from "@vaultkeepr/core";
import { sealVaultWithPassword, type SealedVault } from "./cryptoOrchestration";
import { downloadRemoteVault, fetchRemoteVaultCid } from "./syncClient";
import { signSyncMessage, type SyncIdentity } from "./syncIdentity";
import { decryptSyncPayload } from "./syncPayload";
import "./argon2Setup";

/**
 * Joining an account on the web with a pairing code, then reaching the vault it already published.
 *
 * The code only carries the account secret key (see keyJoin.ts). The vault itself is the encrypted
 * sync payload already stored for that account: the receiver proves ownership with the same signature
 * the extension uses, downloads the payload and opens it with the same key candidates.
 *
 * Rules kept from the extension and the mobile apps:
 * - an existing, different account on this device is never replaced (decideEncryptedImport);
 * - the master password stays required: it seals the local copy that will be unlocked from now on;
 * - nothing is written before every remote step succeeded, and no key material is logged.
 */

export type JoinRestoreFailure = "no_remote_vault" | "account_mismatch" | "sync_failed" | "failed";

export class AccountJoinError extends Error {
  constructor(readonly reason: JoinRestoreFailure) {
    super(reason);
    this.name = "AccountJoinError";
  }
}

export interface RestoredAccount extends SealedVault {
  vault: Vault;
  identity: SyncIdentity;
  secretKey: string;
  syncBaseJson: string;
  syncLastUpdatedAt: number;
}

export interface RestoreDeps {
  fetchCid: typeof fetchRemoteVaultCid;
  download: typeof downloadRemoteVault;
}

const DEFAULT_DEPS: RestoreDeps = { fetchCid: fetchRemoteVaultCid, download: downloadRemoteVault };

export interface AccountJoinDecision {
  secretKey: string;
  adoptsFileKey: boolean;
}

/** The join code carries the account secret key: every client reads its pointer under this identity. */
async function identityFromAccountKey(secretKey: string): Promise<SyncIdentity> {
  const account = await getHiddenWalletFromSecretKey(secretKey);
  return { account, address: account.address, source: "paired-secretkey" };
}

/**
 * Decides which account key wins when the device already holds one. Refuses another account's
 * code instead of overwriting the local vault.
 */
export function decideAccountJoin(deviceKey: string | null, fileKey: string): AccountJoinDecision {
  const decision = decideEncryptedImport({ deviceKey, fileKey });
  if (decision.action === "refuse") throw new AccountJoinError("account_mismatch");
  return {
    secretKey: decision.action === "keep_device_key" ? (deviceKey as string) : fileKey,
    adoptsFileKey: decision.action !== "keep_device_key"
  };
}

/** Reads the account's published vault and opens it with the account key. */
export async function readRemoteVault(
  secretKey: string,
  password: string,
  deps: RestoreDeps = DEFAULT_DEPS
): Promise<{ vault: Vault; updatedAt: number }> {
  const identity = await identityFromAccountKey(secretKey);
  const auth = await signSyncMessage(identity);
  const remote = await deps.fetchCid(identity.address, auth);
  if (!remote.cid) throw new AccountJoinError("no_remote_vault");
  let raw: string;
  try {
    raw = await deps.download(remote.cid);
  } catch {
    throw new AccountJoinError("sync_failed");
  }

  // The extension seals its payload with the account key; older web payloads used the master
  // password. Both candidates exist already in decryptSyncPayload and in the extension.
  const candidates = [secretKey, password];
  for (const secret of candidates) {
    try {
      const opened = await decryptSyncPayload(secret, raw, secretKey, auth.signature);
      return { vault: opened.vault, updatedAt: opened.updatedAt || remote.updatedAt || 0 };
    } catch {
      continue;
    }
  }
  throw new AccountJoinError("sync_failed");
}

/**
 * Full join: refuses another account, opens the remote vault, then seals it locally under the
 * password the user will keep using. Returns nothing persisted: the caller stores it.
 */
export async function restoreAccountVault(
  secretKey: string,
  password: string,
  deviceKey: string | null,
  deps: RestoreDeps = DEFAULT_DEPS
): Promise<RestoredAccount> {
  const { secretKey: accountKey } = decideAccountJoin(deviceKey, secretKey);
  const { vault, updatedAt } = await readRemoteVault(accountKey, password, deps);
  if (vault.secretKey && vault.secretKey.toLowerCase() !== accountKey.toLowerCase()) {
    throw new AccountJoinError("account_mismatch");
  }
  const completeVault: Vault = { ...vault, secretKey: accountKey };
  const sealed = await sealVaultWithPassword(completeVault, password);
  return {
    ...sealed,
    vault: completeVault,
    identity: await identityFromAccountKey(accountKey),
    secretKey: accountKey,
    syncBaseJson: JSON.stringify(completeVault),
    syncLastUpdatedAt: updatedAt
  };
}
