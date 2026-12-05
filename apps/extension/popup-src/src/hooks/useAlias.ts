import { useState, useCallback, useEffect, useRef } from "react";
import { useIdentity } from "@vaultkeepr/smart-account";
import { sendMessage } from "../lib/chromeMessaging";
import type {
  AliasItem,
  AliasListResponse } from
"../lib/aliasApi";





















export function useAlias(
realDestination: string | null,
licenseKey?: string | null,
walletAddressOverride?: string | null)
{
  const { address: identityAddress } = useIdentity();
  const address = identityAddress || walletAddressOverride;
  const [data, setData] = useState<AliasListResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await sendMessage({ type: "LIST_ALIASES" });
      if (!res?.ok) {
        setError(res?.error || "Erreur");
        setData(null);
        return;
      }
      const payload = res.data;
      if (!payload) {
        setData({ mainAddress: null, mainAliasActive: null, aliases: [] });
        return;
      }
      setData({
        mainAddress: payload.mainAddress ?? null,
        mainAliasActive:
        typeof payload.mainAliasActive === "boolean" ?
        payload.mainAliasActive :
        null,
        aliases: (payload.aliases ?? []).map((a) => ({
          id: a.id,
          address: a.address,
          siteName: a.siteName,
          active: a.active,
          createdAt: a.createdAt
        }))
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur");
      setData(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (address) load();else
    setData(null);

  }, [address]);















  const loadRef = useRef(load);
  loadRef.current = load;
  useEffect(() => {
    if (typeof chrome === "undefined" || !chrome?.runtime?.onMessage) {
      return;
    }
    const handler = (msg: {type?: string;}) => {
      if (msg?.type === "ALIAS_CREATED" || msg?.type === "ALIAS_UPDATED") {
        loadRef.current();
      }
    };
    chrome.runtime.onMessage.addListener(handler);
    return () => chrome.runtime.onMessage.removeListener(handler);
  }, []);

  const create = useCallback(
    async (siteName?: string | null): Promise<AliasItem | null> => {
      if (!realDestination?.trim()) return null;
      setError(null);
      try {
        const res = await sendMessage({
          type: "CREATE_ALIAS_FROM_PANEL",
          data: {
            realDestination: realDestination.trim(),
            siteName: siteName ?? null,
            licenseKey: licenseKey ?? null
          }
        });
        if (!res?.ok || !res.data) {
          setError(res?.error || "Erreur");
          return null;
        }
        const created: AliasItem = {
          id: res.data.id,
          address: res.data.address,
          siteName: res.data.siteName,
          active: res.data.active
        };
        setData((prev) => ({
          mainAddress: prev?.mainAddress ?? null,
          mainAliasActive: prev?.mainAliasActive ?? true,
          aliases: [...(prev?.aliases ?? []), created]
        }));
        return created;
      } catch (e) {
        setError(e instanceof Error ? e.message : "Erreur");
        return null;
      }
    },
    [realDestination, licenseKey]
  );

  const toggleMainAliasActive = useCallback(
    async (active: boolean): Promise<boolean> => {
      setError(null);
      try {
        const res = await sendMessage({
          type: "TOGGLE_MAIN_ALIAS_ACTIVE",
          data: { active }
        });
        if (!res?.ok) {
          setError(res?.error || "Erreur");
          return false;
        }
        setData((prev) => prev ? { ...prev, mainAliasActive: active } : null);
        return true;
      } catch (e) {
        setError(e instanceof Error ? e.message : "Erreur");
        return false;
      }
    },
    []
  );

  const toggleActive = useCallback(
    async (aliasId: string, active: boolean): Promise<boolean> => {
      setError(null);
      try {
        const res = await sendMessage({
          type: "TOGGLE_ALIAS_ACTIVE",
          data: { aliasId, active }
        });
        if (!res?.ok) {
          setError(res?.error || "Erreur");
          return false;
        }
        setData((prev) =>
        prev ?
        {
          ...prev,
          aliases: prev.aliases.map((a) =>
          a.id === aliasId ? { ...a, active } : a
          )
        } :
        null
        );
        return true;
      } catch (e) {
        setError(e instanceof Error ? e.message : "Erreur");
        return false;
      }
    },
    []
  );

  const remove = useCallback(
    async (aliasId: string): Promise<boolean> => {
      setError(null);
      try {
        const res = await sendMessage({
          type: "DELETE_ALIAS",
          data: { aliasId }
        });
        if (!res?.ok) {
          setError(res?.error || "Erreur");
          return false;
        }
        setData((prev) =>
        prev ?
        {
          ...prev,
          aliases: prev.aliases.filter((a) => a.id !== aliasId)
        } :
        null
        );
        return true;
      } catch (e) {
        setError(e instanceof Error ? e.message : "Erreur");
        return false;
      }
    },
    []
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
    refresh: load,
    canUse: !!(address && realDestination?.trim())
  };
}