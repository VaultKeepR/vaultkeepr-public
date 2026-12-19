import type {loadFromIpfs} from "./ipfsSync";

type LoadFromIpfs = typeof loadFromIpfs;

/**
 * True when the remote payload is newer than the last version this device read or wrote.
 *
 * Every upload path reads the remote pointer strictly and pulls first when this is true, so a local
 * vault that is behind the remote one is merged instead of overwriting it. A restore from a backup
 * file resets the baseline to 0 (see the import handlers): the remote is then always considered
 * newer, one merge happens before any publication, and a restored old file can never overwrite a
 * vault that moved on after it was exported.
 */
export function remoteNeedsPull(remoteUpdatedAt: number, lastKnown: number): boolean {
  if (!Number.isFinite(remoteUpdatedAt)) return false;
  return remoteUpdatedAt > 0 && remoteUpdatedAt > (Number.isFinite(lastKnown) ? lastKnown : 0);
}

/**
 * True when the password opens the remote vault version, false when it does not (wrong password, from the
 * commitment check). Any other failure (network, malformed payload) is thrown: the caller stops, never writes.
 * The loader is passed in, so this module does not pull the sync runtime in (and stays easy to test).
 */

/**
 * True when the password opens the remote vault version, false when it does not (wrong password, from the
 * commitment check). Any other failure (network, malformed payload) is thrown: the caller stops, never writes.
 * The loader is passed in, so this module does not pull the sync runtime in (and stays easy to test).
 */
export async function remoteOpensWith(
  load: LoadFromIpfs,
  cid: string,
  password: string,
  signature: string,
  derive?: Parameters<LoadFromIpfs>[4]
): Promise<boolean> {
  try {
    await load(cid, password, signature, undefined, derive);
    return true;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (/Mot de passe incorrect|Déchiffrement impossible/.test(msg)) return false;
    throw e;
  }
}
