"use client";

import { useState } from "react";
import {
  combineFragmentsAndDecrypt,
  decryptFragment,
  getFragmentFromChain,
  isContractConfigured,
  type FragmentContractConfig } from
"@vaultkeepr/recovery";
import { fetchFromStorage } from "@vaultkeepr/ipfs";
import { getDeviceFragment } from "../lib/fragmentStorage";
import { resolveExtensionFragmentedManifest } from "../lib/fragmentedLookup";
import { useLocale } from "../context/LocaleContext";
import { FragmentHint } from "./FragmentHint";
import { sendMessage } from "../lib/chromeMessaging";
import type { VaultEntry } from "../types";

const API_BASE =
typeof window !== "undefined" && (window as unknown as {VAULT_APP_URL?: string;}).VAULT_APP_URL ||
"https://app.vaultkeepr.xyz";

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64.replace(/\s/g, ""));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}


interface EncryptedVaultPayload {
  ciphertext: string;
  nonce: string;
  commitment?: string;
}

export interface FragmentedRecoveryFormProps {
  onRecovered: (entries: VaultEntry[]) => void;
  onBack: () => void;
}

export function FragmentedRecoveryForm({ onRecovered, onBack }: FragmentedRecoveryFormProps) {
  const { t } = useLocale();
  const [recoveryId, setRecoveryId] = useState("");
  const [accountAddress, setAccountAddress] = useState("");
  const [password, setPassword] = useState("");
  const [contactFragmentB64, setContactFragmentB64] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleRecover = async () => {
    const rid = recoveryId.trim();
    const pwd = password.trim();
    if (!rid) {
      setError(t("fragmented.errorRecoveryIdRequired"));
      return;
    }
    if (!pwd) {
      setError(t("fragmented.errorPasswordRequired"));
      return;
    }
    if (rid.length !== 32 || !/^[a-f0-9]+$/.test(rid)) {
      setError(t("fragmented.errorRecoveryIdInvalid"));
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const lookup = await resolveExtensionFragmentedManifest(rid, accountAddress, (lookupIdHash) =>
        fetch(`${API_BASE}/api/fragmented/${lookupIdHash}`)
      );
      if (!lookup.ok) {
        if (lookup.reason === "http-error") throw new Error(lookup.error || `Manifest: ${lookup.status}`);
        throw new Error("Manifest: 404");
      }
      const { manifest, lookupIdHash, candidates } = lookup;
      const [vaultJson, ...deviceResults] = await Promise.all([
        fetchFromStorage(manifest.vaultCid),
        ...candidates.map(async (candidate) => ({
          candidate,
          device: await getDeviceFragment(candidate).catch(() => null)
        }))
      ]);
      const encryptedVault = JSON.parse(vaultJson) as EncryptedVaultPayload;
      const fragments: Uint8Array[] = [];
      const deviceResult = deviceResults.find((entry) => entry.device);
      if (deviceResult?.device) fragments.push(deviceResult.device.fragment);
      if (contactFragmentB64.trim()) {
        try {
          fragments.push(base64ToBytes(contactFragmentB64.trim()));
        } catch {
          throw new Error(t("fragmented.errorContactPartInvalid"));
        }
      }
      const configRes = await fetch(chrome.runtime.getURL("config.json"));
      const extConfig = await configRes.json();
      const contractConfig: FragmentContractConfig = { contractAddress: extConfig?.fragmentContractAddress || "" };
      if (isContractConfigured(contractConfig)) {
        const contractPayload = await getFragmentFromChain(lookupIdHash, contractConfig);
        if (contractPayload) {
          try {
            const payload = JSON.parse(contractPayload);
            fragments.push(decryptFragment(payload, rid));
          } catch {

          }
        }
      }
      for (const [, cid] of Object.entries(manifest.partCids)) {
        const partJson = await fetchFromStorage(cid);
        const payload = JSON.parse(partJson) as {version: 5;fragmentIndex: number;ciphertext: string;nonce: string;};
        fragments.push(decryptFragment(payload, rid));
      }
      if (fragments.length < manifest.threshold) {
        throw new Error(
          t("fragmented.errorPartsInsufficient").
          replace("{have}", String(fragments.length)).
          replace("{need}", String(manifest.threshold))
        );
      }
      const vault = await combineFragmentsAndDecrypt(
        fragments,
        { ...encryptedVault, version: 2 },
        manifest.threshold
      );
      const res = await sendMessage({ type: "RECOVER_FRAGMENTED", vault, password: pwd });
      if (!res?.ok) throw new Error(res?.error || t("fragmented.errorPersistence"));
      onRecovered(vault.entries as VaultEntry[]);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fragmented-recovery-form" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <p style={{ fontSize: 12, color: "var(--vk-text-muted)", margin: 0 }}>
        {t("fragmented.recoveryDesc")}
      </p>
      <div>
        <label className="detail-field-label" style={{ fontSize: 11, display: "block", marginBottom: 4 }}>
          {t("fragmented.recoveryIdLabel")}
        </label>
        <input
          type="text"
          className="add-input"
          value={recoveryId}
          onChange={(e) => {setRecoveryId(e.target.value);setError(null);}}
          placeholder={t("fragmented.recoveryIdPlaceholder")}
          style={{ width: "100%", fontFamily: "monospace", fontSize: 12 }}
          disabled={loading}
          autoComplete="off" />

      </div>
      <div>
        <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 4 }}>
          <label className="detail-field-label" style={{ fontSize: 11, margin: 0 }}>
            {t("fragmented.accountAddressLabel")}
          </label>
          <FragmentHint text={t("fragmented.accountAddressHint")} />
        </div>
        <input
          type="text"
          className="add-input"
          value={accountAddress}
          onChange={(e) => {setAccountAddress(e.target.value);setError(null);}}
          placeholder={t("fragmented.accountAddressPlaceholder")}
          style={{ width: "100%", fontFamily: "monospace", fontSize: 12 }}
          disabled={loading}
          autoComplete="off" />

      </div>
      <div>
        <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 4 }}>
          <label className="detail-field-label" style={{ fontSize: 11, margin: 0 }}>
            {t("common.masterPassword")}
          </label>
          <FragmentHint text={t("fragmented.tooltipMasterPasswordRecover")} />
        </div>
        <input
          type="password"
          className="add-input"
          value={password}
          onChange={(e) => {setPassword(e.target.value);setError(null);}}
          placeholder={t("fragmented.passwordPlaceholder")}
          style={{ width: "100%" }}
          disabled={loading}
          autoComplete="current-password" />
        
      </div>
      <div>
        <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 4 }}>
          <label className="detail-field-label" style={{ fontSize: 11, margin: 0 }}>
            {t("fragmented.contactPartLabel")}
          </label>
          <FragmentHint text={t("fragmented.tooltipContactPartRecover")} />
        </div>
        <textarea
          value={contactFragmentB64}
          onChange={(e) => {setContactFragmentB64(e.target.value);setError(null);}}
          placeholder={t("fragmented.contactPartPlaceholder")}
          className="add-input"
          style={{ width: "100%", minHeight: 56, resize: "vertical", fontFamily: "monospace", fontSize: 11 }}
          disabled={loading} />
        
      </div>
      {error && <p style={{ fontSize: 12, color: "var(--vk-destructive)", margin: 0 }}>{error}</p>}
      <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
        <button
          type="button"
          className="btn-fill"
          onClick={handleRecover}
          disabled={loading || !recoveryId.trim() || !password.trim()}
          style={{ flex: 1 }}>
          
          {loading ? t("common.loading") : t("fragmented.recoverVault")}
        </button>
        <button type="button" className="btn-copy" onClick={onBack} disabled={loading}>
          {t("common.back")}
        </button>
      </div>
    </div>);

}