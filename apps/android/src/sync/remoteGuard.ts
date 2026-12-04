import type {loadFromIpfs} from "./ipfsSync";

type LoadFromIpfs = typeof loadFromIpfs;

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
