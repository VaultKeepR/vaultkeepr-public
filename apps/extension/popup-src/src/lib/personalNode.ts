// Personal IPFS node settings (« Nœud IPFS perso »): empty rpcUrl = managed cloud (default),
// filled = vault syncs through the user's own Kubo node via IPNS. Free, not premium-gated.

export interface PersonalNodeConfig {
  rpcUrl: string;
  token: string;
  gatewayUrl?: string;
  ipnsName?: string;
}

const STORAGE_KEY = "vaultKeeperPersonalNode";

export async function getPersonalNode(): Promise<PersonalNodeConfig | null> {
  try {
    const r = (await chrome.storage.local.get(STORAGE_KEY)) as Record<string, unknown>;
    const cfg = r[STORAGE_KEY] as PersonalNodeConfig | undefined;
    if (!cfg || !cfg.rpcUrl || !cfg.token) return null;
    return cfg;
  } catch {
    return null;
  }
}

export async function setPersonalNode(cfg: PersonalNodeConfig | null): Promise<void> {
  if (!cfg) {
    await chrome.storage.local.remove(STORAGE_KEY);
    return;
  }
  await chrome.storage.local.set({
    [STORAGE_KEY]: {
      rpcUrl: cfg.rpcUrl.trim().replace(/\/$/, ""),
      token: cfg.token.trim(),
      gatewayUrl: (cfg.gatewayUrl || "").trim().replace(/\/$/, ""),
      ipnsName: (cfg.ipnsName || "").trim()
    }
  });
}

/** The IPNS name is generated at first personal sync; the background stores it back here. */
export async function setPersonalNodeIpnsName(ipnsName: string): Promise<void> {
  const cfg = await getPersonalNode();
  if (!cfg) return;
  await setPersonalNode({ ...cfg, ipnsName });
}

/** Accepts the content of vaultkeepr-node.json ({ rpcUrl, token, gatewayUrl }) or a bare RPC URL. */
export function parsePersonalNodeConfig(text: string): PersonalNodeConfig | null {
  const s = (text || "").trim();
  if (!s) return null;
  if (s.startsWith("{")) {
    try {
      const j = JSON.parse(s) as Partial<PersonalNodeConfig>;
      if (!j.rpcUrl || !j.token) return null;
      return {
        rpcUrl: String(j.rpcUrl),
        token: String(j.token),
        gatewayUrl: j.gatewayUrl ? String(j.gatewayUrl) : undefined,
        ipnsName: j.ipnsName ? String(j.ipnsName) : undefined
      };
    } catch {
      return null;
    }
  }
  if (/^https?:\/\/\S+$/.test(s)) return { rpcUrl: s, token: "" };
  return null;
}

/** « Tester la connexion »: RPC id call with the token. True only on a 200 from Kubo. */
export async function testPersonalNode(cfg: PersonalNodeConfig): Promise<boolean> {
  try {
    const res = await fetch(`${cfg.rpcUrl.replace(/\/$/, "")}/api/v0/id`, {
      method: "POST",
      headers: { Authorization: `Bearer ${cfg.token}` }
    });
    return res.ok;
  } catch {
    return false;
  }
}