import AsyncStorage from "@react-native-async-storage/async-storage";
import { setIpfsGateways, setPersonalIpnsGateway } from "@vaultkeepr/ipfs";

// « Nœud IPFS perso » (self-hosting): empty/absent = managed cloud, the default. Free, not premium-gated.
export interface PersonalNodeConfig {
  rpcUrl: string;
  token: string;
  gatewayUrl?: string;
  ipnsName?: string;
}

const KEY = "vaultKeeperPersonalNode";

export async function getPersonalNode(): Promise<PersonalNodeConfig | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return null;
    const cfg = JSON.parse(raw) as PersonalNodeConfig;
    if (!cfg.rpcUrl || !cfg.token) return null;
    return cfg;
  } catch {
    return null;
  }
}

export async function setPersonalNode(cfg: PersonalNodeConfig | null): Promise<void> {
  if (!cfg) {
    await AsyncStorage.removeItem(KEY);
    return;
  }
  await AsyncStorage.setItem(
    KEY,
    JSON.stringify({
      rpcUrl: cfg.rpcUrl.trim().replace(/\/$/, ""),
      token: cfg.token.trim(),
      gatewayUrl: (cfg.gatewayUrl || "").trim().replace(/\/$/, ""),
      ipnsName: (cfg.ipnsName || "").trim()
    })
  );
}

/** The IPNS name is generated at the first personal sync; the sync code stores it back here. */
export async function setPersonalNodeIpnsName(ipnsName: string): Promise<void> {
  const cfg = await getPersonalNode();
  if (cfg) await setPersonalNode({ ...cfg, ipnsName });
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

/** Personal reads: the user's node gateway first, our/public gateways as fallback. No-op in managed mode. */
export async function applyPersonalReadGateways(): Promise<void> {
  const cfg = await getPersonalNode();
  if (!cfg) return;
  setIpfsGateways([...(cfg.gatewayUrl ? [`${cfg.gatewayUrl}/ipfs`] : []), "https://ipfs.vaultkeepr.xyz/ipfs"]);
  if (cfg.gatewayUrl) setPersonalIpnsGateway(`${cfg.gatewayUrl}/ipns`);
}