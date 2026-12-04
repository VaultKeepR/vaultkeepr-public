// Personal IPFS node (« Nœud IPFS perso ») for the background: same settings key as the popup
// (popup-src/src/lib/personalNode.ts). Empty/absent = managed cloud, the default.

const STORAGE_KEY = "vaultKeeperPersonalNode";

export async function readPersonalNode() {
  try {
    const r = await chrome.storage.local.get(STORAGE_KEY);
    const c = r[STORAGE_KEY];
    return c && c.rpcUrl && c.token ? c : null;
  } catch {
    return null;
  }
}

// The IPNS name is generated at the first personal sync (key vaultkeepr-vault on the node).
export async function writePersonalIpnsName(name) {
  const c = await readPersonalNode();
  if (!c) return null;
  c.ipnsName = name;
  await chrome.storage.local.set({ [STORAGE_KEY]: c });
  return name;
}

// Explicit French errors: personal mode never falls back silently to the managed cloud.
export function personalPublishError(e) {
  const msg = e?.message || String(e);
  if (msg.includes("ipfs-node-unauthorized")) {
    return "Token refusé par le nœud IPFS perso. Recollez vaultkeepr-node.json dans les réglages.";
  }
  if (msg.includes("ipfs-node-unreachable")) {
    return "Nœud IPFS perso injoignable. Lancez-le (./start.sh) puis réessayez. Vault local inchangé.";
  }
  if (msg.includes("ipfs-publish-failed")) {
    return "Publish sur le nœud IPFS perso échoué (" + msg + "). Vault local inchangé.";
  }
  if (msg.includes("ipfs-keygen-failed")) {
    return "Création de la clé IPNS échouée (" + msg + "). Vault local inchangé.";
  }
  return "Nœud IPFS perso : " + msg + ". Vault local inchangé.";
}