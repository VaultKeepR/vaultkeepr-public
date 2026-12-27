"use client";

import { useState } from "react";
import { Button, Input, SectionHeader, useToasts } from "@vaultkeepr/ui";
import { bytesToHex, createEmptyVault, type Vault, type VaultEntry } from "@vaultkeepr/core";
import {
  combineFragmentsAndDecrypt,
  decryptFragment,
  getFragmentFromChain
} from "@vaultkeepr/recovery";
import { useVault } from "@/lib/vault-web/useVault";
import { getDeviceFragment } from "@/lib/vault-web/fragmentDeviceStore";
import { createIndexedDbVaultStore } from "@/lib/vault-web/storeIndexedDb";
import {
  addressOnlyAccount,
  fragmentedLookupCandidates,
  resolveIdentityPair
} from "@/lib/vault-web/syncIdentity";
import { fetchVaultStorage } from "@/lib/vault-web/storageClient";
import { parseShardInput } from "@/lib/vault-web/shamirHelpers";
import { useVaultLocale } from "../i18n";
import { requestPostImportOffer } from "@/lib/vault-web/postImportNotice";
import { resolveFragmentContractAddress } from "./ShamirSetup";
import { logger } from "@vaultkeepr/logger";

const RECOVERY_ID_RE = /^[0-9a-f]{32}$/;
const MASTER_PASSWORD_MIN = 12;

class ShamirLocalizedError extends Error {}

interface FragmentedManifest {
  version: number;
  lookupIdHash: string;
  vaultCid: string;
  threshold: number;
  total: number;
  partCids: Record<string, string>;
  updatedAt: number;
}

interface RecoveredVault {
  entries: VaultEntry[];
  folders: string[];
}

interface ShamirRecoveryProps {
  onBack: () => void;
  onAdopted?: () => void;
}

export function ShamirRecovery({ onBack, onAdopted }: ShamirRecoveryProps) {
  const { t } = useVaultLocale();
  const { state, createWithPassword, saveVault } = useVault();
  const [recoveryId, setRecoveryId] = useState("");
  const [contactPart, setContactPart] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recovered, setRecovered] = useState<RecoveredVault | null>(null);
  const [adoptPassword, setAdoptPassword] = useState("");
  const [adoptBusy, setAdoptBusy] = useState(false);
  const [adoptDialogOpen, setAdoptDialogOpen] = useState(false);
  const [adoptError, setAdoptError] = useState<string | null>(null);

  const handleRecover = async (): Promise<void> => {
    const rid = recoveryId.trim().toLowerCase();
    if (!RECOVERY_ID_RE.test(rid)) {
      setError(t("shamirErrorRecoveryId"));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const storedBlob = await createIndexedDbVaultStore().get().catch((e) => { logger.warn("[web] indexeddb vault read (recovery) failed:", (e as Error)?.message); return null; });
      const pair = storedBlob?.syncWalletAddress
        ? await resolveIdentityPair(addressOnlyAccount(storedBlob.syncWalletAddress))
        : null;
      let manifest: FragmentedManifest | null = null;
      for (const lookupIdHash of fragmentedLookupCandidates(rid, pair?.aaAddress ?? null)) {
        const manifestRes = await fetch(`/api/fragmented/${lookupIdHash}`);
        if (manifestRes.ok) {
          manifest = (await manifestRes.json()) as FragmentedManifest;
          break;
        }
        if (manifestRes.status !== 404) {
          throw new ShamirLocalizedError(t("shamirErrorRecover"));
        }
      }
      if (!manifest) {
        throw new ShamirLocalizedError(t("shamirErrorLookup"));
      }
      const vaultJson = await fetchVaultStorage(manifest.vaultCid);
      const storedVault = JSON.parse(vaultJson) as { ciphertext: string; nonce: string; commitment?: string };
      const encryptedVault = { ...storedVault, version: 2 };

      const candidates: Uint8Array[] = [];
      const seen = new Set<string>();
      const pushFragment = (fragment: Uint8Array | null): void => {
        if (!fragment) return;
        const key = bytesToHex(fragment);
        if (seen.has(key)) return;
        seen.add(key);
        candidates.push(fragment);
      };

      for (const lookupIdHash of fragmentedLookupCandidates(rid, pair?.aaAddress ?? null)) {
        try {
          pushFragment(await getDeviceFragment(lookupIdHash));
        } catch {}
        try {
          const chainPayload = await getFragmentFromChain(lookupIdHash, {
            contractAddress: resolveFragmentContractAddress()
          });
          if (chainPayload) {
            const payload = JSON.parse(chainPayload) as {
              version: 5;
              fragmentIndex: number;
              ciphertext: string;
              nonce: string;
            };
            pushFragment(decryptFragment(payload, rid));
          }
        } catch (e) { logger.warn("[web] shamir fragment rejected failed:", (e as Error)?.message); }
      }

      const raw = contactPart.trim();
      if (raw) {
        const parsed = parseShardInput(raw);
        if (!parsed) {
          setError(t("shamirErrorShardInvalid").replace("{n}", "1"));
          return;
        }
        pushFragment(parsed);
      }

      const partEntries = Object.entries(manifest.partCids ?? {}).sort(
        (a, b) => Number(a[0]) - Number(b[0])
      );
      for (const [, cid] of partEntries) {
        const partJson = await fetchVaultStorage(cid);
        const payload = JSON.parse(partJson) as {
          version: 5;
          fragmentIndex: number;
          ciphertext: string;
          nonce: string;
        };
        pushFragment(decryptFragment(payload, rid));
      }

      if (candidates.length < manifest.threshold) {
        setError(
          t("shamirErrorInsufficient")
            .replace("{have}", String(candidates.length))
            .replace("{need}", String(manifest.threshold))
        );
        return;
      }
      const vault = await combineFragmentsAndDecrypt(candidates, encryptedVault, manifest.threshold);
      setRecovered({ entries: vault.entries, folders: vault.folders });
    } catch (e) {
      setError(e instanceof ShamirLocalizedError ? e.message : t("shamirErrorRecover"));
    } finally {
      setBusy(false);
    }
  };

  const adoptVault = async (recoveredVault: RecoveredVault): Promise<void> => {
    setAdoptBusy(true);
    setAdoptError(null);
    try {
      if (adoptPassword.length < MASTER_PASSWORD_MIN) {
        throw new Error("too-short");
      }
      await createWithPassword(adoptPassword);
      const adopted: Vault = {
        ...createEmptyVault(),
        entries: recoveredVault.entries,
        folders: recoveredVault.folders
      };
      await saveVault(adopted);
      requestPostImportOffer("postImportNoticeCreated");
      onAdopted?.();
    } catch {
      setAdoptError(t("shamirErrorAdopt"));
    } finally {
      setAdoptBusy(false);
    }
  };

  if (recovered) {
    return (
      <div data-testid="shamir-recovery" className="flex flex-col gap-4">
      <SectionHeader title={t("shamirRecoveredTitle")} />
      <p className="text-sm text-vk-muted">{t("shamirAdoptDescription")}</p>
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm text-vk-text">{t("shamirAdoptEntriesLabel")}</span>
          <span data-testid="shamir-adopt-entries" className="text-sm text-vk-muted">
            {recovered.entries.length}
          </span>
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm text-vk-text">{t("shamirAdoptFoldersLabel")}</span>
          <span data-testid="shamir-adopt-folders" className="text-sm text-vk-muted">
            {recovered.folders.length}
          </span>
        </div>
        <label className="flex flex-col gap-1 text-sm text-vk-text">
          {t("shamirAdoptPasswordLabel")}
          <Input
            type="password"
            data-testid="shamir-adopt-password"
            value={adoptPassword}
            onChange={(e) => {
              setAdoptPassword(e.target.value);
              setAdoptError(null);
            }}
            autoComplete="new-password"
            className="px-3 py-1.5"
          />
          <span className="text-xs text-vk-muted">{t("shamirAdoptWarning")}</span>
        </label>
        {adoptError ? (
          <p role="alert" className="text-sm text-vk-destructive">
            {adoptError}
          </p>
        ) : null}
        <div className="flex gap-2">
          <Button variant="accent-ink"
            type="button"
            data-testid="shamir-adopt-confirm"
            disabled={adoptBusy || adoptPassword.length < MASTER_PASSWORD_MIN}
            onClick={() => void adoptVault(recovered)}
            className="self-start"
          >
            {adoptBusy ? t("shamirAdopting") : t("shamirAdoptConfirm")}
          </Button>
          <Button type="button" onClick={onBack} disabled={adoptBusy} variant="secondary">
            {t("back")}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div data-testid="shamir-recovery" className="flex flex-col gap-4">
      <SectionHeader title={t("shamirRecoveryTitle")} />
      <p className="text-sm text-vk-muted">{t("shamirRecoveryDescription")}</p>
      <label className="flex flex-col gap-1 text-sm text-vk-text">
        {t("shamirRecoveryIdLabel")}
        <Input
          type="text"
          data-testid="shamir-recovery-input"
          value={recoveryId}
          onChange={(e) => {
            setRecoveryId(e.target.value);
            setError(null);
          }}
          placeholder={t("shamirRecoveryIdPlaceholder")}
          autoComplete="off"
          className="px-3 py-1.5 font-mono"
        />
      </label>
      <label className="flex flex-col gap-1 text-sm text-vk-text">
        {t("shamirContactInputLabel")}
        <textarea
          data-testid="shamir-contact-input"
          value={contactPart}
          onChange={(e) => {
            setContactPart(e.target.value);
            setError(null);
          }}
          placeholder={t("shamirContactInputPlaceholder")}
          rows={4}
          autoComplete="off"
          className="rounded-vk-sm border border-vk-border bg-vk-surface px-3 py-1.5 font-mono text-xs text-vk-text outline-none focus-visible:ring-2 focus-visible:ring-vk-accent"
        />
        <span className="text-xs text-vk-muted">{t("shamirContactInputHint")}</span>
      </label>
      {error ? (
        <p role="alert" data-testid="shamir-recovery-error" className="text-sm text-vk-destructive">
          {error}
        </p>
      ) : null}
      <div className="flex gap-2">
        <Button variant="accent-ink"
          type="button"
          data-testid="shamir-recover"
          disabled={busy || !recoveryId.trim()}
          onClick={() => void handleRecover()}
          className="self-start"
        >
          {busy ? t("shamirRecovering") : t("shamirRecoverySubmit")}
        </Button>
        <Button type="button" onClick={onBack} disabled={busy} variant="secondary">
          {t("back")}
        </Button>
      </div>
    </div>
  );
}
