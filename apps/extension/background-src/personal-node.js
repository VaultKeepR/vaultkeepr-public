// Personal IPFS node (« Nœud IPFS perso ») for the background: same settings key as the popup
// (popup-src/src/lib/personalNode.ts). Empty/absent = managed cloud, the default.

const STORAGE_KEY = "vaultKeeperPersonalNode";
export const PERSONAL_VAULT_KEY = "vaultkeepr-vault";

export async function readPersonalNode(strict = false) {
  try {
    const r = await chrome.storage.local.get(STORAGE_KEY);
    const c = r[STORAGE_KEY];
    return c && c.rpcUrl && c.token ? c : null;
  } catch (error) {
    if (strict) throw error;
    return null;
  }
}

// Only a successful key/gen proves this name is new. The shared idempotent
// createIpnsKey can also return a previously published name from key/list.
export async function createPersonalIpnsName({ rpcUrl, token }) {
  const query = new URLSearchParams({ arg: PERSONAL_VAULT_KEY, type: "rsa", size: "2048" });
  const response = await fetch(`${rpcUrl.trim().replace(/\/$/, "")}/api/v0/key/gen?${query}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(90_000)
  });
  const result = response.ok ? await response.json() : null;
  const name = result?.Id || result?.Keys?.[0]?.Id;
  if (typeof name !== "string" || !name.trim()) {
    throw new Error("Création IPNS non confirmée. Si une clé existe déjà, renseignez son nom IPNS dans les réglages.");
  }
  return name;
}

export async function writePersonalIpnsName(previous, name, checkSession) {
  const current = await readPersonalNode(true);
  if (!current || current.rpcUrl !== previous.rpcUrl || current.token !== previous.token ||
      current.ipnsName !== previous.ipnsName) {
    throw new Error("Les réglages du nœud IPFS ont changé pendant la synchronisation.");
  }
  await checkSession();
  await chrome.storage.local.set({ [STORAGE_KEY]: { ...current, ipnsName: name } });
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