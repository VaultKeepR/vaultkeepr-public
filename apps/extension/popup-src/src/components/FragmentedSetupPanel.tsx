"use client";

import { useState, useRef, useEffect } from "react";
import QRCode from "qrcode";
import {
  createFragmentedVault,
  generateRecoveryId,
  encryptFragmentsForStorage,
  DEFAULT_FRAGMENTED_CONFIG,
  isContractConfigured,
  type FragmentContractConfig } from
"@vaultkeepr/recovery";
import { createEmptyVault } from "@vaultkeepr/core";
import { saveDeviceFragment } from "../lib/fragmentStorage";
import { copyWithAutoClear } from "../lib/secureClipboard";
import { useLocale } from "../context/LocaleContext";
import { FragmentHint } from "./FragmentHint";
import { sendMessage } from "../lib/chromeMessaging";
import type { VaultEntry } from "../types";

const API_BASE =
typeof window !== "undefined" && (window as unknown as {VAULT_APP_URL?: string;}).VAULT_APP_URL ||
"https://app.vaultkeepr.xyz";

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

type FragmentedSetupAuth = {
  walletAddress: string;
  ownerAddress?: string;
  signature: string;
};

async function requestFragmentedSetupAuth(): Promise<FragmentedSetupAuth | null> {
  try {
    const r = await sendMessage<{
      ok?: boolean;
      walletAddress?: string;
      ownerAddress?: string;
      signature?: string;
    }>({ type: "FRAGMENTED_SETUP_AUTH" });
    if (!r?.ok || !r.walletAddress || !r.signature) return null;
    const auth: FragmentedSetupAuth = {
      walletAddress: r.walletAddress,
      signature: r.signature
    };
    if (r.ownerAddress) auth.ownerAddress = r.ownerAddress;
    return auth;
  } catch {
    return null;
  }
}

export interface FragmentedSetupPanelProps {
  entries: VaultEntry[];
  onClose: () => void;
  onDone?: () => void;
}

export function FragmentedSetupPanel({ entries, onClose, onDone }: FragmentedSetupPanelProps) {
  const { t } = useLocale();
  const [recoveryId, setRecoveryId] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [contactFragmentB64, setContactFragmentB64] = useState<string | null>(null);
  const [lookupIdHash, setLookupIdHash] = useState<string | null>(null);
  const [smartcontractPayload, setSmartcontractPayload] = useState<string | null>(null);
  const [storeOnChainLoading, setStoreOnChainLoading] = useState(false);
  const [storeOnChainDone, setStoreOnChainDone] = useState(false);
  const [storeTxHash, setStoreTxHash] = useState<string | null>(null);
  const [contractConfig, setContractConfig] = useState<FragmentContractConfig | null>(null);
  const [error, setError] = useState<string | null>(null);
  const qrCanvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    fetch(chrome.runtime.getURL("config.json")).
    then((r) => r.json()).
    then((c) => setContractConfig({ contractAddress: c?.fragmentContractAddress || "" }));
  }, []);

  useEffect(() => {
    if (contactFragmentB64 && qrCanvasRef.current) {
      QRCode.toCanvas(qrCanvasRef.current, contactFragmentB64, { width: 180, margin: 2 }).catch(() => {});
    }
  }, [contactFragmentB64]);




  const handleGenerate = () => {
    setRecoveryId(generateRecoveryId());
    setError(null);
  };

  const handleSetup = async () => {
    if (!recoveryId.trim()) {
      setError(t("fragmented.errorRecoveryIdRequired"));
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const vault = { ...createEmptyVault(), entries };
      const { encryptedVault, fragments, lookupIdHash, config } = await createFragmentedVault(
        vault,
        recoveryId.trim(),
        DEFAULT_FRAGMENTED_CONFIG
      );
      const encryptedParts = encryptFragmentsForStorage(
        fragments,
        recoveryId.trim(),
        [config.distribution.ipfs, config.distribution.contact, config.distribution.smartcontract, config.distribution.api]
      );
      const encryptedVaultJson = JSON.stringify({
        ciphertext: encryptedVault.ciphertext,
        nonce: encryptedVault.nonce,
        commitment: encryptedVault.commitment
      });
      const auth = await requestFragmentedSetupAuth();
      if (!auth) throw new Error(t("fragmented.errorSetupAuth"));
      const res = await fetch(`${API_BASE}/api/fragmented/setup`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lookupIdHash,
          encryptedVault: encryptedVaultJson,
          encryptedParts,
          threshold: config.threshold,
          total: config.total,
          ...auth
        })
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        const serverError = typeof data?.error === "string" ? data.error : "";
        if (res.status === 403 && /premium/i.test(serverError)) {
          throw new Error(t("fragmented.errorPremiumRequired"));
        }
        throw new Error(serverError || `${res.status}`);
      }
      saveDeviceFragment(
        fragments[config.distribution.device],
        config.distribution.device,
        lookupIdHash,
        config.threshold,
        config.total
      );
      const contactIdx = config.distribution.contact;
      const contactFragment = fragments[contactIdx];
      setContactFragmentB64(bytesToBase64(contactFragment));
      setLookupIdHash(lookupIdHash);
      setSmartcontractPayload(JSON.stringify(encryptedParts[2]));
      setDone(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  };

  const handleCopyRecoveryId = () => recoveryId && copyWithAutoClear(recoveryId);
  const handleCopyContactFragment = () => contactFragmentB64 && copyWithAutoClear(contactFragmentB64);

  const handleStoreOnChain = async () => {
    if (
      !lookupIdHash ||
      !smartcontractPayload ||
      storeOnChainLoading ||
      !isContractConfigured(contractConfig ?? { contractAddress: "" })) return;
    setStoreOnChainLoading(true);
    setError(null);
    try {
      const r = await sendMessage<{
        ok?: boolean;
        txHash?: string | null;
        error?: string;
      }>({
        type: "FRAGMENTED_STORE_ONCHAIN",
        lookupIdHash,
        smartcontractPayload
      });
      if (!r?.ok) {
        const code = typeof r?.error === "string" ? r.error : "failed";
        const errorKey =
          code === "premium-required" ? "fragmented.errorPremiumRequired" :
          code === "verify-failed" ? "fragmented.storeVerifyFailed" :
          code === "missing-signer" ? "fragmented.errorSetupAuth" :
          code === "nonce-unavailable" ? "fragmented.storeNonceUnavailable" :
          code === "not-configured" ? "fragmented.storeOnChainConfigHint" :
          "fragmented.storeRelayFailed";
        setError(t(errorKey));
        return;
      }
      setStoreTxHash(typeof r.txHash === "string" ? r.txHash : null);
      setStoreOnChainDone(true);
    } catch {
      setError(t("fragmented.storeRelayFailed"));
    } finally {
      setStoreOnChainLoading(false);
    }
  };

  return (
    <>
    <div className="generator-panel-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="generator-panel" style={{ maxWidth: 360 }} onClick={(e) => e.stopPropagation()}>
        <div className="generator-panel-header">
          <span>{t("fragmented.title")}</span>
          <button type="button" className="btn-close" onClick={onClose}>
            ×
          </button>
        </div>
        <div className="generator-panel-body" style={{ padding: 14, display: "flex", flexDirection: "column", gap: 12 }}>
          {!done ?
            <>
              <p style={{ fontSize: 12, color: "var(--vk-text-muted)" }}>
                {t("fragmented.setupDesc")}
              </p>
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 4 }}>
                  <label className="detail-field-label" style={{ fontSize: 11, margin: 0 }}>
                    {t("fragmented.recoveryIdLabel")}
                  </label>
                  <FragmentHint text={t("fragmented.tooltipRecoveryIdSetup")} />
                </div>
                <div style={{ display: "flex", gap: 8, marginTop: 0 }}>
                  <input
                    type="text"
                    className="add-input"
                    value={recoveryId}
                    onChange={(e) => {
                      setRecoveryId(e.target.value);
                      setError(null);
                    }}
                    placeholder={t("fragmented.placeholderGenerateOrPaste")}
                    style={{ flex: 1, fontFamily: "monospace", fontSize: 12 }} />
                
                  <button type="button" className="btn-copy" onClick={handleGenerate}>
                    {t("fragmented.generateRecoveryId")}
                  </button>
                </div>
              </div>
              {error && <p style={{ fontSize: 12, color: "var(--vk-destructive)" }}>{error}</p>}
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <button
                  type="button"
                  className="btn-fill"
                  onClick={handleSetup}
                  disabled={loading || !recoveryId.trim()}
                  style={{ flex: 1, minWidth: 0 }}>
                
                  {loading ? t("common.loading") : t("fragmented.activate3of5")}
                </button>
                <FragmentHint text={t("fragmented.tooltipActivate3of5")} />
              </div>
            </> :

            <>
              <p style={{ fontSize: 12, color: "#4ade80", fontWeight: 600 }}>
                {t("fragmented.partsUploaded")}
              </p>
              <div style={{ display: "flex", alignItems: "flex-start", gap: 6 }}>
                <p style={{ fontSize: 11, color: "var(--vk-text-muted)", margin: 0, flex: 1 }}>
                  {t("fragmented.saveRecoveryId")}
                </p>
                <FragmentHint text={t("fragmented.tooltipRecoveryIdAfterSetup")} />
              </div>
              <div
                className="detail-field-value"
                style={{ padding: 10, fontSize: 11, fontFamily: "monospace", wordBreak: "break-all", cursor: "pointer" }}
                onClick={handleCopyRecoveryId}
                role="button">
              
                {recoveryId}
              </div>
              <button type="button" className="btn-copy" style={{ fontSize: 11 }} onClick={handleCopyRecoveryId}>
                {t("fragmented.copyRecoveryId")}
              </button>
              <div style={{ display: "flex", alignItems: "flex-start", gap: 6 }}>
                <p style={{ fontSize: 11, color: "var(--vk-text-muted)", margin: 0, flex: 1 }}>
                  {t("fragmented.contactPartExport")}
                </p>
                <FragmentHint text={t("fragmented.tooltipContactPart")} />
              </div>
              {contactFragmentB64 &&
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
                  <canvas ref={qrCanvasRef} style={{ background: "#fff", padding: 8, borderRadius: 8 }} />
                  <button type="button" className="btn-copy" style={{ fontSize: 11 }} onClick={handleCopyContactFragment}>
                    {t("fragmented.pasteContactPart")}
                  </button>
                </div>
              }
              {error && <p style={{ fontSize: 12, color: "var(--vk-destructive)" }}>{error}</p>}
              {lookupIdHash && smartcontractPayload && !storeOnChainDone && (
              isContractConfigured(contractConfig ?? { contractAddress: "" }) ?
              <>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <button
                    type="button"
                    className="btn-fill"
                    onClick={handleStoreOnChain}
                    disabled={storeOnChainLoading}
                    style={{ fontSize: 12, flex: 1, minWidth: 0 }}>
              
                      {storeOnChainLoading ? t("common.loading") : t("fragmented.storeOnChain")}
                    </button>
                    <FragmentHint text={t("fragmented.tooltipStoreOnChain")} />
                  </div>
                </> :

              <p style={{ fontSize: 11, color: "var(--vk-text-muted)" }}>
                    {t("fragmented.storeOnChainConfigHint")}
                  </p>)

              }
              {storeOnChainDone &&
              <div style={{ fontSize: 12, color: "#4ade80", fontWeight: 600 }}>
                  <p>{t("fragmented.storeOnChainDone")}</p>
                  {storeTxHash &&
                <a
                  href={`https://basescan.org/tx/${storeTxHash}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ fontSize: 11, color: "var(--vk-accent)", marginTop: 4, display: "block" }}>
                
                      {t("fragmented.viewTransaction")}
                    </a>
                }
                </div>
              }
              <button type="button" className="btn-fill" onClick={() => {onDone?.();onClose();}}>
                {t("common.close")}
              </button>
            </>
            }
        </div>
      </div>
    </div>
    </>);

}