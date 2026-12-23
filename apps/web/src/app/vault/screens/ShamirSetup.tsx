"use client";

import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Button, Input, SectionHeader, useToasts } from "@vaultkeepr/ui";
import { bytesToHex, createEmptyVault, deriveKeyFromPasswordArgon2, getFragmentDomain, hexToBytes, signStoreFragmentMeta, signStoreFragmentMetaWithSigner } from "@vaultkeepr/core";
import {
  createFragmentedVault,
  encryptFragmentsForStorage,
  generateRecoveryId,
  DEFAULT_FRAGMENTED_CONFIG,
  getFragmentNonceFromChain,
  waitForFragmentOwnership
} from "@vaultkeepr/recovery";
import { useVault } from "@/lib/vault-web/useVault";
import { saveDeviceFragment } from "@/lib/vault-web/fragmentDeviceStore";
import { createIndexedDbVaultStore } from "@/lib/vault-web/storeIndexedDb";
import { vaultApiBase } from "@/lib/vault-web/vaultApiBase";
import {
  resolveLocalIdentity,
  resolveIdentityPair,
  buildFragmentedSetupAuth,
  computeAaLookupIdHash,
  type SyncIdentity
} from "@/lib/vault-web/syncIdentity";
import { deriveWebLocalIdentityAccount, isValidVaultSecretKey } from "@/lib/vault-web/webLocalIdentity";
import { bytesToBase64 } from "@/lib/vault-web/shamirHelpers";
import { useVaultLocale } from "../i18n";
import { scheduleDefaultClipboardClear } from "./useCopyFlash";

function utf8ToHex(input: string): string {
  return bytesToHex(new TextEncoder().encode(input));
}

export function resolveFragmentContractAddress(env: Record<string, string | undefined> = process.env as Record<string, string | undefined>): string {
  return (
    env.NEXT_PUBLIC_FRAGMENT_CONTRACT_ADDRESS ||
    env.NEXT_PUBLIC_FRAGMENT_CONTRACT_ADDRESS_BASE ||
    // VaultKeeperFragments v2 on Base mainnet (chain 8453), deployed and
    // verified; see docs/fragment-contract-redeploy.md.
    "0x50CE009755bbb70FB88a0683DEe346CB32D2Db1E"
  );
}

interface ShamirSetupProps {
  onBack: () => void;
}

export function ShamirSetup({ onBack }: ShamirSetupProps) {
  const { t } = useVaultLocale();
  const { push } = useToasts();
  const { state, requiresBackupPassword, backupPasswordSet, verifyBackupPassword, getSyncIdentityAccount } = useVault();
  const [recoveryId, setRecoveryId] = useState(() => generateRecoveryId());
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [contactPartB64, setContactPartB64] = useState<string | null>(null);
  const [lookupIdHash, setLookupIdHash] = useState<string | null>(null);
  const [smartContractPart, setSmartContractPart] = useState<{ payload: string; backupOwner: string | null } | null>(null);
  const [deviceStored, setDeviceStored] = useState(false);
  const [lookupStored, setLookupStored] = useState<boolean | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [onChainBusy, setOnChainBusy] = useState(false);
  const [onChainDone, setOnChainDone] = useState(false);
  const [txHash, setTxHash] = useState<string | null>(null);
  const [onChainError, setOnChainError] = useState<string | null>(null);

  if (state.status !== "unlocked" || !state.vault) {
    return (
      <div data-testid="shamir-setup" className="flex flex-col gap-4">
        <p className="text-sm text-vk-muted">{t("errorGeneric")}</p>
      </div>
    );
  }

  const backupPasswordMode = requiresBackupPassword;
  if (backupPasswordMode && !backupPasswordSet) {
    return (
      <div data-testid="shamir-setup" className="flex flex-col gap-4">
        <SectionHeader title={t("shamirSetupTitle")} />
        <p
          data-testid="shamir-backup-required"
          role="alert"
          className="rounded-vk-sm border border-vk-destructive bg-vk-destructive-soft p-3 text-sm text-vk-destructive"
        >
          {t("shamirBackupRequired")}
        </p>
        <Button type="button" onClick={onBack} variant="secondary" className="self-start">
          {t("back")}
        </Button>
      </div>
    );
  }

  const vault = state.vault;
  const config = DEFAULT_FRAGMENTED_CONFIG;
  const total = config.total;
  const threshold = config.threshold;

  const handleCopyRecoveryId = (): void => {
    void navigator.clipboard.writeText(recoveryId).then(() => {
      scheduleDefaultClipboardClear();
      push(t("copied"), "success");
    });
  };

  const handleCopyContactPart = (): void => {
    if (!contactPartB64) return;
    void navigator.clipboard.writeText(contactPartB64).then(() => {
      scheduleDefaultClipboardClear();
      push(t("copied"), "success");
    });
  };

  const handleCreate = async (): Promise<void> => {
    if (!password || busy) return;
    setBusy(true);
    setError(null);
    // The backup password authorizes setup; it is not the vault's signing key.
    const backupAccount = backupPasswordMode ? getSyncIdentityAccount() : null;
    const backupIdentityChanged = () => backupPasswordMode && (!backupAccount || getSyncIdentityAccount() !== backupAccount);
    setLookupStored(null);
    setLookupError(null);
    setDeviceStored(false);
    setContactPartB64(null);
    setLookupIdHash(null);
    setSmartContractPart(null);
    setOnChainDone(false);
    setTxHash(null);
    setOnChainError(null);
    try {
      if (backupPasswordMode && !(await verifyBackupPassword(password))) {
        setError(t("shamirBackupPasswordMismatch"));
        return;
      }
      if (backupIdentityChanged()) throw new Error("sync-identity-unavailable");
      const result = await createFragmentedVault(
        { ...createEmptyVault(), entries: vault.entries },
        recoveryId,
        config
      );
      const effectiveLookupIdHash = await (async () => {
        try {
          const vaultSecretKey = vault.secretKey && isValidVaultSecretKey(vault.secretKey) ? vault.secretKey : null;
          let identity: SyncIdentity;
          if (backupAccount) {
            identity = { account: backupAccount, address: backupAccount.address, source: "local" };
          } else if (vaultSecretKey) {
            const account = await deriveWebLocalIdentityAccount(password, vaultSecretKey);
            identity = { account, address: account.address, source: "local" };
          } else {
            const blob = await createIndexedDbVaultStore().get();
            if (!blob?.kdfSaltHex) throw new Error("kdf-salt-missing");
            const ownerKeyHex = bytesToHex(deriveKeyFromPasswordArgon2(password, hexToBytes(blob.kdfSaltHex)));
            identity = resolveLocalIdentity(ownerKeyHex);
          }
          const pair = await resolveIdentityPair(identity.account);
          const auth = await buildFragmentedSetupAuth(identity, pair.aaAddress);
          const effectiveHash = pair.aaAddress ? computeAaLookupIdHash(recoveryId, pair.aaAddress) : result.lookupIdHash;
          const encryptedParts = encryptFragmentsForStorage(
            result.fragments,
            recoveryId,
            [config.distribution.ipfs, config.distribution.contact, config.distribution.smartcontract, config.distribution.api]
          );
          if (backupIdentityChanged()) throw new Error("sync-identity-unavailable");
          const res = await fetch("/api/fragmented/setup", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              lookupIdHash: effectiveHash,
              encryptedVault: JSON.stringify({
                ciphertext: result.encryptedVault.ciphertext,
                nonce: result.encryptedVault.nonce,
                commitment: result.encryptedVault.commitment
              }),
              encryptedParts,
              threshold,
              total,
              walletAddress: auth.walletAddress,
              ownerAddress: auth.ownerAddress,
              signature: auth.signature
            })
          });
          if (!res.ok) {
            const data = (await res.json().catch(() => ({}))) as { error?: string };
            throw new Error(data.error || String(res.status));
          }
          if (backupIdentityChanged()) throw new Error("sync-identity-unavailable");
          setLookupStored(true);
          setSmartContractPart({ payload: JSON.stringify(encryptedParts[2]), backupOwner: backupAccount?.address ?? null });
          return effectiveHash;
        } catch (e) {
          setLookupStored(false);
          setLookupError(e instanceof Error ? e.message : String(e));
          return null;
        }
      })();

      if (backupIdentityChanged()) throw new Error("sync-identity-unavailable");
      await saveDeviceFragment(result.fragments[config.distribution.device], config.distribution.device, effectiveLookupIdHash ?? result.lookupIdHash);
      setDeviceStored(true);
      setLookupIdHash(effectiveLookupIdHash ?? result.lookupIdHash);
      setContactPartB64(bytesToBase64(result.fragments[config.distribution.contact]));
    } catch {
      setError(t("shamirErrorCreate"));
    } finally {
      setBusy(false);
    }
  };

  const handleStoreOnChain = async (): Promise<void> => {
    if (!lookupIdHash || !smartContractPart || onChainBusy || !password) return;
    setOnChainBusy(true);
    setOnChainError(null);
    try {
      const { payload, backupOwner } = smartContractPart;
      const backupSigner = backupOwner ? getSyncIdentityAccount() : null;
      if (backupOwner && backupSigner?.address !== backupOwner) throw new Error(t("shamirErrorCreate"));
      const encryptedPrefix = payload.startsWith("0x") ? payload : `0x${utf8ToHex(payload)}`;
      const contractAddress = resolveFragmentContractAddress();
      const domain = getFragmentDomain({ chainId: 8453, verifyingContract: contractAddress });
      const nonce = await getFragmentNonceFromChain(lookupIdHash, { contractAddress });
      if (nonce === null) throw new Error(t("shamirErrorCreate"));
      const { signature, owner } = backupSigner
        ? await signStoreFragmentMetaWithSigner(backupSigner, lookupIdHash, encryptedPrefix, nonce, domain)
        : await signStoreFragmentMeta(password, lookupIdHash, encryptedPrefix, nonce, domain);
      if (backupSigner && getSyncIdentityAccount() !== backupSigner) throw new Error(t("shamirErrorCreate"));
      const res = await fetch(`${vaultApiBase()}/api/fragmented/relay`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lookupIdHash,
          encryptedPayload: encryptedPrefix,
          owner,
          nonce: nonce.toString(),
          signature,
          chainId: 8453
        })
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; txHash?: string };
      if (!res.ok) {
        throw new Error(data.error || `relay-${res.status}`);
      }
      setTxHash(data.txHash ?? null);
      const ownerOk = await waitForFragmentOwnership(lookupIdHash, owner, { contractAddress: resolveFragmentContractAddress() });
      if (!ownerOk) throw new Error(t("shamirStoreVerifyFailed"));
      setOnChainDone(true);
    } catch (e) {
      setOnChainError(e instanceof Error ? e.message : String(e));
    } finally {
      setOnChainBusy(false);
    }
  };

  const contactPartReady = contactPartB64 !== null;

  return (
    <div data-testid="shamir-setup" className="flex flex-col gap-4">
      <SectionHeader title={t("shamirSetupTitle")} />
      {!contactPartReady ? (
        <>
          <p className="text-sm text-vk-muted">{t("shamirSetupDescription")}</p>
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm text-vk-text">{t("shamirRecoveryIdLabel")}</span>
              <Button
                type="button"
                data-testid="shamir-recovery-id-regenerate"
                onClick={() => setRecoveryId(generateRecoveryId())}
                disabled={busy}
                variant="secondary"
                size="sm"
                className="text-sm"
              >
                {t("shamirRegenerate")}
              </Button>
            </div>
            <code className="break-all rounded-vk-sm border border-vk-border bg-vk-surface px-3 py-1.5 font-mono text-sm text-vk-text">
              {recoveryId}
            </code>
            <p className="text-xs text-vk-muted">{t("shamirRecoveryIdHint")}</p>
          </div>
          <label className="flex flex-col gap-1 text-sm text-vk-text">
            {backupPasswordMode ? t("shamirBackupPasswordLabel") : t("shamirPasswordLabel")}
            <Input
              type="password"
              data-testid="shamir-password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setError(null);
              }}
              autoComplete="current-password"
              className="px-3 py-1.5"
            />
            <span className="text-xs text-vk-muted">
              {backupPasswordMode ? t("shamirBackupPasswordHint") : t("shamirPasswordHint")}
            </span>
          </label>
          {error ? (
            <p role="alert" className="text-sm text-vk-destructive">
              {error}
            </p>
          ) : null}
          <div className="flex gap-2">
            <Button variant="accent-ink"
              type="button"
              data-testid="shamir-create"
              disabled={busy || !password}
              onClick={() => void handleCreate()}
              className="self-start"
            >
              {busy ? t("shamirCreating") : t("shamirCreate")}
            </Button>
            <Button type="button" onClick={onBack} disabled={busy} variant="secondary">
              {t("back")}
            </Button>
          </div>
        </>
      ) : (
        <>
          <div className="flex flex-col gap-2">
            <p className="text-sm text-vk-muted">{t("shamirRecoveryIdHint")}</p>
            <div className="flex items-center gap-2">
              <code
                data-testid="shamir-recovery-id-value"
                className="min-w-0 flex-1 break-all rounded-vk-sm border border-vk-border bg-vk-surface px-3 py-1.5 font-mono text-sm text-vk-text"
              >
                {recoveryId}
              </code>
              <Button
                type="button"
                data-testid="shamir-recovery-id-copy"
                onClick={handleCopyRecoveryId}
                variant="secondary"
                size="sm"
                className="shrink-0 text-sm"
              >
                {t("copy")}
              </Button>
            </div>
          </div>
          <p data-testid="shamir-device-stored" className="rounded-vk-sm border border-vk-border bg-vk-surface p-3 text-sm text-vk-muted">
            {t("shamirDeviceStored")}
          </p>
          <div className="flex flex-col gap-1.5">
            <SectionHeader title={t("shamirPartsTitle")} />
            <p className="text-xs text-vk-muted">{t("shamirThresholdHint")}</p>
            <ul className="flex flex-col gap-1.5">
              {(
                [
                  ["shamirPartDevice", deviceStored ? "saved" : lookupStored === false ? "failed" : "pending"],
                  ["shamirPartContact", contactPartB64 ? "shared" : "pending"],
                  ["shamirPartIpfs", lookupStored === true ? "saved" : lookupStored === false ? "failed" : "pending"],
                  ["shamirPartApi", lookupStored === true ? "saved" : lookupStored === false ? "failed" : "pending"],
                  ["shamirPartChain", onChainDone ? "saved" : onChainError ? "failed" : "pending"]
                ] as const
              ).map(([key, status]) => (
                <li
                  key={key}
                  data-testid={`shamir-part-${key.replace("shamirPart", "").toLowerCase()}`}
                  className="flex items-center justify-between gap-3 rounded-vk-sm border border-vk-border bg-vk-surface px-3 py-1.5"
                >
                  <span className="text-sm text-vk-text">{t(key)}</span>
                  <span
                    className={`rounded-vk-sm border px-2 py-0.5 text-xs font-medium ${
                      status === "saved" || status === "shared"
                        ? "border-vk-success bg-vk-success-soft text-vk-success"
                        : status === "failed"
                          ? "border-vk-destructive bg-vk-destructive-soft text-vk-destructive"
                          : "border-vk-border text-vk-muted"
                    }`}
                  >
                    {t(status === "saved" ? "shamirStatusSaved" : status === "shared" ? "shamirStatusShared" : status === "failed" ? "shamirStatusFailed" : "shamirStatusPending")}
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <div className="flex flex-col gap-2">
            <SectionHeader title={t("shamirContactTitle")} />
            <p className="text-sm text-vk-muted">{t("shamirContactDesc")}</p>
            <div className="flex flex-col items-center gap-3 rounded-vk-sm border border-vk-border bg-white p-4">
              <QRCodeSVG value={contactPartB64 ?? ""} size={180} marginSize={2} />
            </div>
            <Button
              type="button"
              data-testid="shamir-contact-copy"
              onClick={handleCopyContactPart}
              variant="secondary"
              size="sm"
              className="self-start text-sm"
            >
              {t("shamirContactCopy")}
            </Button>
          </div>
          <div className="flex flex-col gap-2">
            <SectionHeader title={t("shamirOnChainTitle")} />
            <p className="text-sm text-vk-muted">{t("shamirOnChainDesc")}</p>
            {onChainDone ? (
              <p data-testid="shamir-onchain-done" className="text-sm text-vk-muted">
                {t("shamirOnChainDone")}
              </p>
            ) : (
              <Button
                type="button"
                data-testid="shamir-onchain-store"
                disabled={onChainBusy || !password}
                onClick={() => void handleStoreOnChain()}
                variant="secondary"
                className="self-start"
              >
                {onChainBusy ? t("shamirOnChainStoring") : t("shamirOnChainAction")}
              </Button>
            )}
            {txHash ? (
              <a
                data-testid="shamir-onchain-tx"
                href={`https://basescan.org/tx/${txHash}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm text-vk-accent underline-offset-2 hover:underline"
              >
                {t("shamirOnChainViewTx")}
              </a>
            ) : null}
            {onChainError ? (
              <p role="alert" data-testid="shamir-onchain-error" className="text-sm text-vk-destructive">
                {t("shamirOnChainRelayUnavailable").replace("{reason}", onChainError)}
              </p>
            ) : null}
          </div>
          {lookupStored === true ? (
            <p data-testid="shamir-lookup-stored" className="text-sm text-vk-muted">
              {t("shamirLookupStored")}
            </p>
          ) : null}
          {lookupStored === false ? (
            <p data-testid="shamir-lookup-failed" className="text-sm text-vk-muted">
              {t("shamirLookupFailed").replace("{reason}", lookupError ?? "")}
            </p>
          ) : null}
          <Button type="button" onClick={onBack} variant="secondary" className="self-start">
            {t("back")}
          </Button>
        </>
      )}
    </div>
  );
}
