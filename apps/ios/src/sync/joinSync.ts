/**
 * Synchronisation before a join code is made, on iOS.
 *
 * Same order as the autosave, with stricter refusals:
 * - the remote pointer and the remote vault are read first; a remote vault that cannot be read refuses (no
 *   unchecked upload);
 * - a remote vault newer than the last version this device knows refuses: nothing is written;
 * - the pointer is published after the upload, so the new device reads this version.
 *
 * Network and storage calls come in through ports (joinSyncPorts.ts builds the real ones), so the order and
 * the refusals are tested without a network.
 */

export type JoinSyncError = "no_delegation" | "remote_unreadable" | "remote_newer" | "wrong_password" | "publish_failed";
export type JoinSyncResult = {ok: true} | {ok: false; error: JoinSyncError};

export type JoinSyncPorts = {
  /** True when an owner proof can be signed now (the account key is readable). */
  canProve(address: string): Promise<boolean>;
  remoteCid(address: string): Promise<string | null>;
  /** Throws when the remote vault cannot be read. */
  remoteUpdatedAt(cid: string): Promise<number>;
  remoteDecrypts(cid: string): Promise<boolean>;
  lastKnownUpdatedAt(address: string): Promise<number>;
  /** Encrypts the current vault: the payload string the upload expects. */
  encryptVault(): Promise<string>;
  payloadUpdatedAt(payload: string): number;
  upload(payload: string, address: string): Promise<string>;
  publish(address: string, cid: string): Promise<boolean>;
  storeCid(address: string, cid: string): Promise<void>;
  storeUpdatedAt(address: string, updatedAt: number): Promise<void>;
};

export async function syncVaultBeforeCode(address: string, ports: JoinSyncPorts): Promise<JoinSyncResult> {
  // The gate is a key that can prove the account now. The error keeps its name for the UI mapping.
  if (!(await ports.canProve(address))) return {ok: false, error: "no_delegation"};
  try {
    const remoteCid = await ports.remoteCid(address);
    if (remoteCid) {
      const remoteUpdatedAt = await ports.remoteUpdatedAt(remoteCid);
      const lastKnown = await ports.lastKnownUpdatedAt(address);
      if (remoteUpdatedAt > 0 && remoteUpdatedAt > lastKnown) return {ok: false, error: "remote_newer"};
      // The password must open the current remote version before anything is overwritten.
      if (!(await ports.remoteDecrypts(remoteCid))) return {ok: false, error: "wrong_password"};
    }
  } catch {
    return {ok: false, error: "remote_unreadable"};
  }
  const payload = await ports.encryptVault();
  const cid = await ports.upload(payload, address);
  const published = await ports.publish(address, cid);
  if (!published) return {ok: false, error: "publish_failed"};
  await ports.storeCid(address, cid);
  await ports.storeUpdatedAt(address, ports.payloadUpdatedAt(payload));
  return {ok: true};
}


