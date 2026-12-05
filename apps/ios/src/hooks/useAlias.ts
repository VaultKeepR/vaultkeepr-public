import { useState, useCallback, useEffect } from "react";
import { useWallet } from "../context/WalletContext";
import { useLocale } from "../context/LocaleContext";
import { ownerProofOrNull } from "../sync/ownerProof";

const ALIAS_MESSAGE_PREFIX = "VaultKeepR alias\n";
const API_BASE = process.env.EXPO_PUBLIC_API_URL || "https://vaultkeepr.xyz";

function buildMessage(): string {
  return ALIAS_MESSAGE_PREFIX + Date.now() + "\n" + crypto.randomUUID();
}

type AliasAuth =
{signature: string;message: string;} |
{delegationSignature: string;sessionId: string;expiryTimestamp: number;};

function authParams(wallet: string, auth: AliasAuth): string {
  const w = `wallet=${encodeURIComponent(wallet)}`;
  if ("delegationSignature" in auth) {
    return `${w}&delegationSignature=${encodeURIComponent(auth.delegationSignature)}&sessionId=${encodeURIComponent(auth.sessionId)}&expiryTimestamp=${auth.expiryTimestamp}`;
  }
  return `${w}&signature=${encodeURIComponent(auth.signature)}&message=${encodeURIComponent(auth.message)}`;
}

export interface AliasItem {
  id: string;
  address: string;
  siteName: string | null;
  active: boolean;
  createdAt?: string;
}

interface AliasListResponse {
  mainAddress: string | null;
  mainAliasActive?: boolean | null;
  aliases: AliasItem[];
}

async function fetchAliases(wallet: string, auth: AliasAuth): Promise<AliasListResponse> {
  const url = `${API_BASE}/api/alias?${authParams(wallet, auth)}`;
  const res = await fetch(url);
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error((err as {error?: string;}).error || `HTTP ${res.status}`);
  }
  return res.json();
}

async function apiCreateAlias(
wallet: string,
auth: AliasAuth,
realDestination: string,
siteName?: string | null)
: Promise<AliasItem> {
  const body: Record<string, unknown> = {
    walletAddress: wallet,
    realDestination,
    siteName: siteName || null,
    ...("delegationSignature" in auth ?
    { delegationSignature: auth.delegationSignature, sessionId: auth.sessionId, expiryTimestamp: auth.expiryTimestamp } :
    { signature: auth.signature, message: auth.message })
  };
  const res = await fetch(`${API_BASE}/api/alias`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error((err as {error?: string;}).error || `HTTP ${res.status}`);
  }
  return res.json();
}

async function apiSetMainAliasActive(wallet: string, auth: AliasAuth, mainAliasActive: boolean): Promise<void> {
  const body: Record<string, unknown> = {
    walletAddress: wallet,
    mainAliasActive,
    ...("delegationSignature" in auth ?
    { delegationSignature: auth.delegationSignature, sessionId: auth.sessionId, expiryTimestamp: auth.expiryTimestamp } :
    { signature: auth.signature, message: auth.message })
  };
  const res = await fetch(`${API_BASE}/api/alias/main`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error((err as {error?: string;}).error || `HTTP ${res.status}`);
  }
}

async function apiSetAliasActive(aliasId: string, wallet: string, auth: AliasAuth, active: boolean): Promise<void> {
  const body: Record<string, unknown> = {
    walletAddress: wallet,
    active,
    ...("delegationSignature" in auth ?
    { delegationSignature: auth.delegationSignature, sessionId: auth.sessionId, expiryTimestamp: auth.expiryTimestamp } :
    { signature: auth.signature, message: auth.message })
  };
  const res = await fetch(`${API_BASE}/api/alias/${aliasId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error((err as {error?: string;}).error || `HTTP ${res.status}`);
  }
}

async function apiDeleteAlias(aliasId: string, wallet: string, auth: AliasAuth): Promise<void> {
  const url = `${API_BASE}/api/alias/${aliasId}?${authParams(wallet, auth)}`;
  const res = await fetch(url, { method: "DELETE" });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error((err as {error?: string;}).error || `HTTP ${res.status}`);
  }
}

export function useAlias(realDestination: string | null) {
  const { t } = useLocale();
  const { address, signMessage } = useWallet();
  const [data, setData] = useState<AliasListResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const getAuth = useCallback(async (allowPrompt = false): Promise<AliasAuth | null> => {
    if (!address) throw new Error(t("alias.walletRequired"));
    // The alias proves the owner with a signature made now (no delegation).
    const proof = await ownerProofOrNull(address, "alias");
    if (proof) return { signature: proof.signature, message: proof.message };
    if (!allowPrompt) return null;
    const msg = buildMessage();
    const sig = await signMessage(msg);
    return { signature: sig, message: msg };
  }, [address, signMessage, t]);

  const load = useCallback(async (allowPrompt = false) => {
    if (!address) {setData(null);return;}
    setLoading(true);
    setError(null);
    try {
      const auth = await getAuth(allowPrompt);
      if (!auth) {
        setData(null);
        return;
      }
      const res = await fetchAliases(address, auth);
      setData(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("common.error"));
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [address, getAuth, t]);

  useEffect(() => {
    if (address) {

      load(false);
    } else {
      setData(null);
    }
  }, [address, load]);

  const create = useCallback(
    async (siteName?: string | null): Promise<AliasItem | null> => {
      if (!address || !realDestination?.trim()) return null;
      setError(null);
      try {
        const auth = await getAuth(true);
        if (!auth) return null;
        const res = await apiCreateAlias(address, auth, realDestination.trim(), siteName);
        setData((prev) => ({
          mainAddress: prev?.mainAddress ?? null,
          mainAliasActive: prev?.mainAliasActive ?? true,
          aliases: [...(prev?.aliases ?? []), res]
        }));
        return res;
      } catch (e) {
        setError(e instanceof Error ? e.message : t("common.error"));
        return null;
      }
    },
    [address, getAuth, realDestination]
  );

  const toggleMainAliasActive = useCallback(
    async (active: boolean): Promise<boolean> => {
      if (!address) return false;
      setError(null);
      try {
        const auth = await getAuth(true);
        if (!auth) return false;
        await apiSetMainAliasActive(address, auth, active);
        setData((prev) => prev ? { ...prev, mainAliasActive: active } : null);
        return true;
      } catch (e) {
        setError(e instanceof Error ? e.message : t("common.error"));
        return false;
      }
    },
    [address, getAuth]
  );

  const toggleActive = useCallback(
    async (aliasId: string, active: boolean): Promise<boolean> => {
      if (!address) return false;
      setError(null);
      try {
        const auth = await getAuth(true);
        if (!auth) return false;
        await apiSetAliasActive(aliasId, address, auth, active);
        setData((prev) =>
        prev ? { ...prev, aliases: prev.aliases.map((a) => a.id === aliasId ? { ...a, active } : a) } : null
        );
        return true;
      } catch (e) {
        setError(e instanceof Error ? e.message : t("common.error"));
        return false;
      }
    },
    [address, getAuth]
  );

  const remove = useCallback(
    async (aliasId: string): Promise<boolean> => {
      if (!address) return false;
      setError(null);
      try {
        const auth = await getAuth(true);
        if (!auth) return false;
        await apiDeleteAlias(aliasId, address, auth);
        setData((prev) => prev ? { ...prev, aliases: prev.aliases.filter((a) => a.id !== aliasId) } : null);
        return true;
      } catch (e) {
        setError(e instanceof Error ? e.message : t("common.error"));
        return false;
      }
    },
    [address, getAuth]
  );

  const mainAliasActive =
  data?.mainAddress == null ?
  null :
  typeof data.mainAliasActive === "boolean" ?
  data.mainAliasActive :
  true;

  return {
    aliases: data?.aliases ?? [],
    mainAddress: data?.mainAddress ?? null,
    mainAliasActive,
    loading,
    error,
    create,
    toggleActive,
    toggleMainAliasActive,
    remove,
    refresh: () => load(true),
    canUse: !!(address && realDestination?.trim())
  };
}