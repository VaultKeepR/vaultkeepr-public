import { useState, useEffect, useCallback } from "react";
import { sendMessage } from "../lib/chromeMessaging";
import {
  scanMultiChainApprovals,
  type TokenApproval } from
"../lib/approvalScanner";

export interface DAppVisit {
  id: string;
  name: string;
  icon: string;
  type: string;
  chains: string[];
  domain: string;
  firstVisit: number;
  lastVisit: number;
  visitCount: number;
  wallet: string | null;
}

export function useDAppTracker() {
  const [visits, setVisits] = useState<DAppVisit[]>([]);
  const [loading, setLoading] = useState(true);
  const [approvals, setApprovals] = useState<TokenApproval[]>([]);
  const [scanLoading, setScanLoading] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const data = await sendMessage({ type: "GET_DAPP_VISITS" });
      if (data && typeof data === "object") {
        const list = Object.values(data).sort(
          (a, b) => b.lastVisit - a.lastVisit
        );
        setVisits(list);
      }
    } catch {
      setVisits([]);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const clearAll = useCallback(async () => {
    await sendMessage({ type: "CLEAR_DAPP_VISITS" });
    setVisits([]);
  }, []);


  const scanApprovals = useCallback(
    async (walletAddress: string, chainIds: number[] = [1]) => {
      setScanLoading(true);
      setScanError(null);
      try {
        const results = await scanMultiChainApprovals(walletAddress, chainIds);
        setApprovals(results);
      } catch (e) {
        setScanError(e instanceof Error ? e.message : "Scan failed");
        setApprovals([]);
      }
      setScanLoading(false);
    },
    []
  );

  const unlimitedCount = approvals.filter((a) => a.isUnlimited).length;

  return {
    visits,
    loading,
    refresh,
    clearAll,
    approvals,
    scanApprovals,
    scanLoading,
    scanError,
    unlimitedCount
  };
}