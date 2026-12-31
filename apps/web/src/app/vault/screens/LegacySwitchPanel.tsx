"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { bytesToHex, isAddress, type Address } from "viem";
import { Button, ConfirmDialog, Input, SectionHeader, useToasts } from "@vaultkeepr/ui";
import { computeSmartAccountAddress, createVaultSmartAccount } from "@vaultkeepr/smart-account";
import {
  isLegacyContractConfigured,
  isPlaceholderEnvelopeCid,
  revokeLegacyOnChain,
  sendHeartbeatOnChain,
  type ArmLegacyClaim,
  type SmartAccountLike
} from "@vaultkeepr/legacy";
import { armWebLegacy } from "@/lib/legacyArmClient";
import { formatProofMessage } from "@/lib/proofMessage";
import { isValidVaultSecretKey } from "@/lib/vault-web/webLocalIdentity";
import { useVault } from "@/lib/vault-web/useVault";
import { useVaultLocale, type VaultMessageKey } from "../i18n";
import { logger } from "@vaultkeepr/logger";
import { readLegacyLocalObject, writeLegacyLocalObject } from "@/lib/vault-web/legacyLocalStore";
import { scheduleDefaultClipboardClear } from "./useCopyFlash";

interface LegacyBeneficiary {
  id: string;
  label: string;
  email?: string;
  address?: string;
}

interface LegacyStatus {
  active: boolean;
  configured: boolean;
  claimed?: boolean;
  daysRemaining?: number | null;
  isInGracePeriod?: boolean;
  envelopeCid?: string | null;
  blockNumber?: number;
  registeredAt?: number;
}

interface LegacyClaimStore {
  envelopeCid: string;
  attemptId?: string;
  confirmed?: boolean;
  claims: ArmLegacyClaim[];
}

const STORAGE_KEY = "vaultKeeperLegacyBeneficiaries";
const CLAIMS_KEY = "vaultKeeperLegacyClaims";
const PENDING_CLAIMS_KEY = "vaultKeeperLegacyPendingClaims";

type LegacyPendingClaims = Record<string, Record<string, LegacyClaimStore>>;
const DELAY_OPTIONS = [30, 90, 180, 365, 730];
const GRACE_OPTIONS = [3, 7, 14, 30];

function loadBeneficiaries(masterKey: Uint8Array | null): LegacyBeneficiary[] {
  const parsed = readLegacyLocalObject<LegacyBeneficiary[]>(STORAGE_KEY, masterKey);
  return Array.isArray(parsed) ? parsed : [];
}

function saveBeneficiaries(list: LegacyBeneficiary[], masterKey: Uint8Array | null): void {
  if (!writeLegacyLocalObject(STORAGE_KEY, masterKey, list)) {
    logger.warn("[web] legacy beneficiaries local save failed");
  }
}

// The claim links are the only copies of the secrets that open the envelope for each heir: they stay on this
// device, encrypted with the unlocked vault key, the same way the beneficiary list does. Nothing is sent anywhere.
function loadClaims(owner: string, masterKey: Uint8Array | null): LegacyClaimStore | null {
  const parsed = readLegacyLocalObject<Record<string, LegacyClaimStore>>(CLAIMS_KEY, masterKey);
  return parsed?.[owner.toLowerCase()] ?? null;
}

function saveClaims(owner: string, record: LegacyClaimStore, masterKey: Uint8Array | null): boolean {
  const all = readLegacyLocalObject<Record<string, LegacyClaimStore>>(CLAIMS_KEY, masterKey) ?? {};
  all[owner.toLowerCase()] = { ...record, confirmed: true };
  return writeLegacyLocalObject(CLAIMS_KEY, masterKey, all);
}

// Pending links are written before the register UserOperation is sent and kept keyed by the new envelope CID,
// next to the currently active links. A lagging or failing status route can never drop the only copy of a secret.
function loadPendingClaims(owner: string, masterKey: Uint8Array | null): Record<string, LegacyClaimStore> {
  const parsed = readLegacyLocalObject<LegacyPendingClaims>(PENDING_CLAIMS_KEY, masterKey);
  return parsed?.[owner.toLowerCase()] ?? {};
}

function savePendingClaim(owner: string, store: LegacyClaimStore, masterKey: Uint8Array | null): boolean {
  const all = readLegacyLocalObject<LegacyPendingClaims>(PENDING_CLAIMS_KEY, masterKey) ?? {};
  const key = owner.toLowerCase();
  if (all[key]?.[store.envelopeCid]) return false;
  all[key] = { ...(all[key] ?? {}), [store.envelopeCid]: store };
  if (!writeLegacyLocalObject(PENDING_CLAIMS_KEY, masterKey, all)) {
    logger.warn("[web] legacy pending claim links local save failed");
    return false;
  }
  return true;
}

function removePendingClaim(owner: string, record: LegacyClaimStore, masterKey: Uint8Array | null): void {
  const { envelopeCid } = record;
  const all = readLegacyLocalObject<LegacyPendingClaims>(PENDING_CLAIMS_KEY, masterKey);
  if (!all) return;
  const key = owner.toLowerCase();
  const byCid = all[key];
  const current = byCid?.[envelopeCid];
  if (!current || current.attemptId !== record.attemptId) return;
  delete byCid[envelopeCid];
  if (Object.keys(byCid).length === 0) delete all[key];
  if (!writeLegacyLocalObject(PENDING_CLAIMS_KEY, masterKey, all)) {
    logger.warn("[web] legacy pending claim links local clear failed");
  }
}

function reconcileClaimsWithStatus(owner: string, status: LegacyStatus, masterKey: Uint8Array | null): LegacyClaimStore | null {
  const cid = status.configured && status.active ? status.envelopeCid?.trim() : undefined;
  if (!cid) return null;
  const previous = loadClaims(owner, masterKey);
  const pending = loadPendingClaims(owner, masterKey);
  const match = pending[cid];
  if (!match) return previous?.envelopeCid.trim() === cid ? previous : null;

  // Move confirmed links to the active slot, keeping prior links available by CID.
  if (previous && previous.envelopeCid.trim() !== cid && !pending[previous.envelopeCid] &&
      !savePendingClaim(owner, { ...previous, confirmed: true }, masterKey)) return match;
  if (saveClaims(owner, match, masterKey)) removePendingClaim(owner, match, masterKey);
  return match;
}

interface LegacyObservation {
  active: boolean;
  envelopeCid?: string | null;
  blockNumber: number;
  registeredAt: number;
}

// A conflicting registration at or above the observed height, read again at strictly higher heights.
interface Challenger {
  observation: LegacyObservation;
  reads: number;
}

interface RevokeWatch {
  cid?: string;
  registeredAt?: number;
  receiptBlock?: number;
  source: "revoke" | "rearm";
}

const OBSERVATION_KEY = "vk-legacy-observation:";
const MIN_BLOCK_KEY = "vk-legacy-min-block:";
const REVOKE_WATCH_KEY = "vk-legacy-revoke:";
const REVOKE_INTENT_KEY = "vk-legacy-revoke-intent:";
const ACTION_DELAYS = [600, 2500, 2500, 3000, 3000];
const REVOKE_DELAYS = [0, 600, 2500, 5000, 10000, 20000, 30000, 30000, 30000];
// A reorg is accepted only after this many consistent reads at increasing heights.
const CONFIRMING_READS = 3;
// A billion Base blocks would take more than 60 years at the chain's two-second block interval.
const MAX_PLAUSIBLE_BLOCK = 1_000_000_000;

interface LegacyMutation {
  kind: "activate" | "rearm" | "revoke";
  sessionCurrent: () => boolean;
  startedWrite: boolean;
  cancelled: boolean;
}

// A panel remount shares the writer and its progress. The vault session itself belongs to VaultProvider.
const mutations = new Map<string, LegacyMutation>();
const mutationListeners = new Set<() => void>();
let mutationRevision = 0;

function subscribeMutations(listener: () => void) {
  mutationListeners.add(listener);
  return () => { mutationListeners.delete(listener); };
}

function notifyMutations() {
  mutationRevision++;
  for (const listener of mutationListeners) listener();
}

function getMutation(owner: string): LegacyMutation | undefined {
  const mutation = mutations.get(owner);
  if (mutation?.startedWrite || (mutation && !mutation.cancelled && mutation.sessionCurrent())) return mutation;
}

function validBlock(block: number): boolean {
  return Number.isSafeInteger(block) && block >= 0 && block <= MAX_PLAUSIBLE_BLOCK;
}

function sameObservation(a: LegacyObservation, b: LegacyObservation): boolean {
  return a.active === b.active && a.envelopeCid === b.envelopeCid && a.registeredAt === b.registeredAt;
}

function readCheckpoint(owner: string, masterKey: Uint8Array | null): LegacyObservation | null {
  const checkpoint = readLocal<LegacyObservation>(OBSERVATION_KEY, owner, masterKey);
  return checkpoint && validBlock(checkpoint.blockNumber) ? checkpoint : null;
}

function readLocal<T>(key: string, owner: string, masterKey: Uint8Array | null): T | null {
  return readLegacyLocalObject<T>(key + owner.toLowerCase(), masterKey);
}

function readReceiptFloor(owner: string, masterKey: Uint8Array | null): number {
  const floor = readLocal<number>(MIN_BLOCK_KEY, owner, masterKey);
  return floor !== null && validBlock(floor) ? floor : 0;
}

function writeLocal(key: string, owner: string, value: unknown, masterKey: Uint8Array | null): void {
  // The current panel still retains its in-memory observation when persistence is unavailable.
  writeLegacyLocalObject(key + owner.toLowerCase(), masterKey, value);
}

function observeRevokeReceipt(
  smartAccount: SmartAccountLike,
  onMined: (blockNumber: bigint) => void,
): SmartAccountLike {
  return {
    address: smartAccount.address,
    client: {
      sendUserOperation: (params) => smartAccount.client.sendUserOperation(params),
      waitForUserOperationReceipt: async (params) => {
        const result = await smartAccount.client.waitForUserOperationReceipt(params);
        if (result.success && result.receipt.blockNumber !== undefined) onMined(result.receipt.blockNumber);
        return result;
      },
    },
  };
}

function showsRevokedRegistration(data: LegacyStatus, watch: RevokeWatch): boolean {
  if (!data.active || data.envelopeCid?.trim() !== watch.cid) return false;
  if (watch.receiptBlock !== undefined && data.blockNumber !== undefined) {
    return data.blockNumber < watch.receiptBlock;
  }
  return (data.registeredAt ?? 0) <= (watch.registeredAt ?? 0);
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function LegacySwitchPanel({ premium }: { premium?: { isPremium: boolean } | null }) {
  const vault = useVault();
  const account = vault.state.status === "unlocked" ? vault.getSyncIdentityAccount() : null;
  const context = JSON.stringify([vault.state.status, vault.walletAddress, account?.address, vault.kdfMode, vault.getSessionRevision?.()]);
  return <LegacySwitchPanelForAccount key={context} vault={vault} premium={premium} />;
}

function LegacySwitchPanelForAccount({ vault, premium }: { vault: ReturnType<typeof useVault>; premium?: { isPremium: boolean } | null }) {
  const { t } = useVaultLocale();
  const premiumActive = premium?.isPremium === true;
  const { push } = useToasts();
  const [ownerAddress, setOwnerAddress] = useState<string | null>(null);
  const [status, setStatus] = useState<LegacyStatus | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [beneficiaries, setBeneficiaries] = useState<LegacyBeneficiary[]>([]);
  const [claims, setClaims] = useState<LegacyClaimStore | null>(null);
  const [newLabel, setNewLabel] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newAddress, setNewAddress] = useState("");
  const [delayDays, setDelayDays] = useState(90);
  const [graceDays, setGraceDays] = useState(7);
  const [heartbeatBusy, setHeartbeatBusy] = useState(false);
  const [revokeOpen, setRevokeOpen] = useState(false);
  const [revokeWatch, setRevokeWatch] = useState<RevokeWatch | null>(null);
  const mounted = useRef(false);
  const observation = useRef<LegacyObservation | null>(null);
  const firstInactive = useRef<number | null>(null);
  useLayoutEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const [errorKey, setErrorKey] = useState<VaultMessageKey | null>(null);
  const [beneficiaryFormError, setBeneficiaryFormError] = useState<VaultMessageKey | null>(null);

  const unlocked = vault.state.status === "unlocked" ? vault.state : null;
  // The on-chain identity is resolved by the provider at unlock for every
  // vault kind (hidden wallet from secretKey, or Argon2 of the unlock
  // secret with the vault salt for imported vaults). Paired vaults without
  // a transmitted key cannot sign — the identity stays null for them.
  const identityReady = Boolean(vault.walletAddress) && vault.getSyncIdentityAccount() !== null;
  const chainReady = isLegacyContractConfigured();
  const active = status?.active === true;
  const ownerKey = ownerAddress?.toLowerCase() ?? "";
  const storageMasterKey = vault.masterKey;
  useSyncExternalStore(subscribeMutations, () => mutationRevision, () => 0);
  const mutation = getMutation(ownerKey);
  const canRevoke = !mutation || (mutation.kind === "activate" && !mutation.startedWrite);
  const seenMutation = useRef<LegacyMutation | undefined>(undefined);
  const ownedMutation = useRef<LegacyMutation | undefined>(undefined);

  const requireCurrentSession = () => {
    if (!contextCurrent()) throw new Error("legacyErrorActivation");
  };

  const buildSmartAccount = async (beforeSign = requireCurrentSession): Promise<SmartAccountLike> => {
    const account = vault.getSyncIdentityAccount();
    if (!account) throw new Error("legacyErrorNoIdentity");
    const { address, client } = await createVaultSmartAccount({
      ownerAccount: account, mode: vault.kdfMode === "prf" ? "passkey" : "password"
    });
    const kernel = client.account;
    return {
      address,
      client: {
        sendUserOperation: (params) => {
          beforeSign();
          // viem prepares the operation asynchronously before requesting its final signature.
          const guardedAccount = kernel && {
            ...kernel,
            signUserOperation: async (...args: Parameters<typeof kernel.signUserOperation>) => {
              beforeSign();
              const signature = await kernel.signUserOperation(...args);
              beforeSign();
              return signature;
            },
          };
          return client.sendUserOperation({ ...params, ...(guardedAccount && { account: guardedAccount }) });
        },
        waitForUserOperationReceipt: (params) => client.waitForUserOperationReceipt(params),
      },
    };
  };

  const [account] = useState(() => vault.getSyncIdentityAccount());
  const challenger = useRef<Challenger | null>(null);
  const [session] = useState(() => ({ vault, revision: vault.getSessionRevision?.() }));
  const contextCurrent = useCallback(() => {
    const current = session.vault.getSyncIdentityAccount()?.address;
    return session.vault.getSessionRevision?.() === session.revision && current !== undefined && account !== null &&
      current.toLowerCase() === account.address.toLowerCase();
  }, [session, account]);

  const beginMutation = (kind: LegacyMutation["kind"]) => {
    if (!contextCurrent()) return;
    const previous = getMutation(ownerKey);
    if (previous && !(kind === "revoke" && previous.kind === "activate" && !previous.startedWrite)) return;
    const next = { kind, sessionCurrent: contextCurrent, startedWrite: false, cancelled: false };
    ownedMutation.current = next;
    mutations.set(ownerKey, next);
    notifyMutations();
    return next;
  };

  const endMutation = (finished: LegacyMutation) => {
    if (mutations.get(ownerKey) !== finished) return;
    mutations.delete(ownerKey);
    notifyMutations();
  };

  const receiptFloor = useRef(0);
  const rememberReceipt = (owner: string, blockNumber?: bigint) => {
    if (blockNumber === undefined || !validBlock(Number(blockNumber))) return;
    const floor = readReceiptFloor(owner, storageMasterKey);
    receiptFloor.current = Math.max(receiptFloor.current, floor, Number(blockNumber));
    writeLocal(MIN_BLOCK_KEY, owner, receiptFloor.current, storageMasterKey);
  };

  const refreshStatus = useCallback(async (owner: string): Promise<LegacyStatus | null> => {
    let data: LegacyStatus | null = null;
    try {
      const res = await fetch(`/api/legacy/status?owner=${owner}`, { cache: "no-store", signal: AbortSignal.timeout(8000) });
      if (res.ok) data = (await res.json()) as LegacyStatus;
    } catch {}
    if (!contextCurrent()) return null;
    if (data && mounted.current) setStatusLoading(false);
    if (!data?.configured) {
      // A transport failure can leave the initial view unavailable, but cannot undo an accepted observation.
      firstInactive.current = null;
      challenger.current = null;
      if (mounted.current) setStatus((current) => current ?? { configured: false, active: false });
      return null;
    }

    const { blockNumber, registeredAt, active: isActive, envelopeCid } = data;
    if (blockNumber === undefined || registeredAt === undefined || !validBlock(blockNumber) ||
        !Number.isSafeInteger(registeredAt) || registeredAt < 0 || typeof isActive !== "boolean") {
      firstInactive.current = null;
      challenger.current = null;
      return null;
    }
    const saved = readCheckpoint(owner, storageMasterKey);
    const seen = observation.current;
    const previous = saved && (!seen || saved.blockNumber >= seen.blockNumber) ? saved : seen;
    const floor = Math.max(receiptFloor.current, readReceiptFloor(owner, storageMasterKey));
    // A catching-up node can give any number of genuine but outdated reads below this height.
    if (blockNumber < floor || (previous && blockNumber < previous.blockNumber)) {
      challenger.current = null;
      firstInactive.current = null;
      if (mounted.current) setClaims(null);
      return null;
    }
    const read = { blockNumber, registeredAt, active: isActive, envelopeCid };
    if (previous && !sameObservation(read, previous) &&
        (blockNumber === previous.blockNumber || (isActive && previous.active && registeredAt < previous.registeredAt))) {
      if (mounted.current) setClaims(null);
      const current = challenger.current;
      const repeated = current && sameObservation(current.observation, read) && blockNumber > current.observation.blockNumber;
      challenger.current = { observation: read, reads: repeated ? current.reads + 1 : 1 };
      if (challenger.current.reads < CONFIRMING_READS) return null;
    } else {
      challenger.current = null;
      const watch = readLocal<RevokeWatch>(REVOKE_WATCH_KEY, owner, storageMasterKey);
      if (!isActive && (previous?.active || (!previous && watch))) {
        if (firstInactive.current === null) firstInactive.current = blockNumber;
        if (blockNumber <= firstInactive.current) return null;
      }
    }
    firstInactive.current = null;
    const accepted = read;
    observation.current = accepted;
    writeLocal(OBSERVATION_KEY, owner, accepted, storageMasterKey);
    if (mounted.current) {
      const watch = readLocal<RevokeWatch>(REVOKE_WATCH_KEY, owner, storageMasterKey);
      setStatus(data);
      setClaims(watch && showsRevokedRegistration(data, watch) ? null : reconcileClaimsWithStatus(owner, data, storageMasterKey));
    }
    return data;
  }, [contextCurrent]);

  useEffect(() => {
    const previousMutation = seenMutation.current;
    seenMutation.current = mutation;
    const finished = previousMutation && previousMutation !== ownedMutation.current && !mutation;
    if (finished && ownerAddress) {
      setBeneficiaries(loadBeneficiaries(storageMasterKey));
      setRevokeWatch(readLocal<RevokeWatch>(REVOKE_WATCH_KEY, ownerAddress, storageMasterKey));
      void refreshStatus(ownerAddress);
    }
  }, [mutation, ownerAddress, refreshStatus]);

  useEffect(() => {
    let cancelled = false;
    setBeneficiaries(loadBeneficiaries(storageMasterKey));
    if (!account) {
      setStatusLoading(false);
      return;
    }
    void computeSmartAccountAddress(account)
      .catch(() => account.address)
      .then((owner) => {
        if (cancelled) return;
        const address = owner ?? account.address;
        setOwnerAddress(address);
        const watch = readLocal<RevokeWatch>(REVOKE_WATCH_KEY, address, storageMasterKey);
        setRevokeWatch(watch);
        const checkpoint = readCheckpoint(address, storageMasterKey);
        if (checkpoint?.active) setStatus({ ...checkpoint, configured: true });
        if (watch) return;
        void (async () => {
          // Let a lagging node catch up within the existing bounded retry window.
          if (await refreshStatus(address) || (!checkpoint && !challenger.current)) return;
          for (const delay of ACTION_DELAYS) {
            await wait(delay);
            if (cancelled || await refreshStatus(address)) return;
          }
        })();
      });
    return () => { cancelled = true; };
  }, [account, refreshStatus]);

  // Keep the post-revoke watch through a brief inactive window so a registration
  // already in flight in another tab can become visible. Resume on a new mount.
  useEffect(() => {
    if (!ownerAddress || !revokeWatch) return;
    const owner = ownerAddress;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    let index = 0;
    let inactive = false;
    const poll = async () => {
      const data = await refreshStatus(owner);
      if (cancelled) return;
      if (data?.active && !showsRevokedRegistration(data, revokeWatch)) {
        writeLocal(REVOKE_WATCH_KEY, owner, null, storageMasterKey);
        setRevokeWatch(null);
        return;
      }
      if (data?.active === false) {
        inactive = true;
        setErrorKey((current) => current === "legacyErrorRevokeUnconfirmed" ? null : current);
      } else if (index === 5 && !inactive && revokeWatch.source === "revoke") {
        setErrorKey("legacyErrorRevokeUnconfirmed");
      }
      index++;
      if (index < REVOKE_DELAYS.length) {
        timer = setTimeout(() => void poll(), REVOKE_DELAYS[index]);
      } else if (inactive && observation.current?.active === false) {
        writeLocal(REVOKE_WATCH_KEY, owner, null, storageMasterKey);
        setRevokeWatch(null);
      }
    };
    timer = setTimeout(() => void poll(), REVOKE_DELAYS[index]);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [ownerAddress, refreshStatus, revokeWatch]);

  useEffect(() => {
    if (!ownerKey) return;
    const onStorage = (event: StorageEvent) => {
      if (event.key === OBSERVATION_KEY + ownerKey || event.key === MIN_BLOCK_KEY + ownerKey) {
        const checkpoint = readCheckpoint(ownerKey, storageMasterKey);
        const seen = observation.current;
        const floor = readReceiptFloor(ownerKey, storageMasterKey);
        if (seen && (floor > seen.blockNumber || (checkpoint && !sameObservation(checkpoint, seen)))) setClaims(null);
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [ownerKey]);

  const waitForStatus = async (owner: string, expectedCid?: string, current = contextCurrent): Promise<boolean> => {
    for (const delay of ACTION_DELAYS) {
      await wait(delay);
      if (!current()) return false;
      const data = await refreshStatus(owner);
      if (!data) continue;
      if (expectedCid === undefined ? !data.active : data.active && data.envelopeCid?.trim() === expectedCid) {
        return true;
      }
    }
    return false;
  };

  const startRevokeWatch = (owner: string, source: RevokeWatch["source"], receiptBlock?: number) => {
    const watch = { cid: status?.envelopeCid?.trim(), registeredAt: status?.registeredAt, receiptBlock, source };
    writeLocal(REVOKE_WATCH_KEY, owner, watch, storageMasterKey);
    if (mounted.current && contextCurrent()) {
      setClaims(null);
      setRevokeWatch(watch);
    }
  };

  const updateBeneficiaries = (next: LegacyBeneficiary[]) => {
    setBeneficiaries(next);
    saveBeneficiaries(next, storageMasterKey);
  };

  const editBeneficiaries = (next: LegacyBeneficiary[]) => {
    const pending = getMutation(ownerKey);
    if (pending?.startedWrite) return;
    if (pending?.kind === "activate" || pending?.kind === "rearm") {
      pending.cancelled = true;
      notifyMutations();
    }
    updateBeneficiaries(next);
  };

  const beneficiaryFormValid = Boolean(newLabel.trim()) && (Boolean(newEmail.trim()) || isAddress(newAddress));

  const handleAddBeneficiary = () => {
    if (!newLabel.trim() || !beneficiaryFormValid) return;
    if (beneficiaries.length >= 5) {
      setBeneficiaryFormError("legacyErrorTooMany");
      return;
    }
    if (newAddress && !isAddress(newAddress)) {
      setBeneficiaryFormError("legacyErrorInvalidAddress");
      return;
    }
    editBeneficiaries([
      ...beneficiaries,
      {
        id: `bene-${Date.now()}`,
        label: newLabel.trim(),
        email: newEmail.trim() || undefined,
        address: newAddress && isAddress(newAddress) ? newAddress : undefined
      }
    ]);
    setBeneficiaryFormError(null);
    setNewLabel("");
    setNewEmail("");
    setNewAddress("");
    setErrorKey(null);
  };

  const handleRemoveBeneficiary = (id: string) => {
    editBeneficiaries(beneficiaries.filter((b) => b.id !== id));
  };

  // Every beneficiary needs a usable designation: an address of their own, or an email to receive the claim link.
  const armable = beneficiaries.length > 0;

  // An operation that outlived the panel still tells the user: in the panel when it is open, otherwise by toast.
  const report = (key: VaultMessageKey) => {
    if (!contextCurrent()) return;
    if (mounted.current) setErrorKey(key);
    else push(t(key), "danger");
  };

  /**
   * Arms the legacy for real: the encrypted envelope is built and stored first, then its identifier is registered
   * on-chain. Re-arming (an old registration with a placeholder identifier) revokes first, because the contract
   * refuses a second registration while one is active.
   */
  const handleActivate = async (revokeFirst = false) => {
    if (!premiumActive) {
      setErrorKey("legacyErrorPremiumRequired");
      return;
    }
    if (!ownerAddress) return;
    if (!armable) {
      setErrorKey("legacyErrorBeneficiaryRequired");
      return;
    }
    const masterKey = vault.masterKey;
    const vaultCid = vault.remoteCid;
    const account = vault.getSyncIdentityAccount();
    const vaultSecretKey = vault.state.status === "unlocked" && vault.state.vault ? vault.state.vault.secretKey ?? null : null;
    if (!masterKey || !account) {
      setErrorKey("legacyErrorNoIdentity");
      return;
    }
    if (!vaultSecretKey || !isValidVaultSecretKey(vaultSecretKey)) {
      setErrorKey("legacyErrorNoSecretKey");
      return;
    }
    if (!vaultCid) {
      setErrorKey("legacyErrorNoVaultCid");
      return;
    }
    const operation = beginMutation(revokeFirst ? "rearm" : "activate");
    if (!operation) return;
    const operationCurrent = () => contextCurrent() && !operation.cancelled && mutations.get(ownerKey) === operation;
    const revokeIntent = readLocal<string>(REVOKE_INTENT_KEY, ownerAddress, storageMasterKey);
    const beneficiarySnapshot = JSON.stringify(beneficiaries);
    const canRegister = () => operationCurrent() &&
      readLocal<string>(REVOKE_INTENT_KEY, ownerAddress, storageMasterKey) === revokeIntent &&
      JSON.stringify(loadBeneficiaries(storageMasterKey)) === beneficiarySnapshot;
    const beforeRegister = () => {
      if (!canRegister()) throw new Error("legacyErrorActivation");
    };
    setErrorKey(null);
    const owner = ownerAddress;
    let revokedActive = false;
    let pending: LegacyClaimStore | undefined;
    try {
      const sa = await buildSmartAccount(beforeRegister);
      if (!operationCurrent()) return;
      if (revokeFirst) {
        let receiptBlock: number | undefined;
        operation.startedWrite = true;
        notifyMutations();
        const revoked = await revokeLegacyOnChain(observeRevokeReceipt(sa, (blockNumber) => {
          receiptBlock = Number(blockNumber);
          rememberReceipt(owner, blockNumber);
        }));
        if (!revoked) {
          report("legacyErrorRevoke");
          return;
        }
        revokedActive = true;
        startRevokeWatch(owner, "rearm", receiptBlock);
        if (!operationCurrent()) return;
      }
      beforeRegister();
      const result = await armWebLegacy({
        ownerAddress: ownerAddress as Address,
        walletAddress: account.address,
        masterKeyHex: bytesToHex(masterKey),
        vaultSecretKeyHex: vaultSecretKey,
        vaultCid,
        delayDays,
        gracePeriodDays: graceDays,
        beneficiaries: beneficiaries.map((b) => ({
          label: b.label,
          email: b.email,
          address: b.address && isAddress(b.address) ? (b.address as Address) : undefined
        })),
        signMessage: (message) => {
          beforeRegister();
          return account.signMessage({ message });
        },
        smartAccount: sa,
        appUrl:
          (process.env.NEXT_PUBLIC_LANDING_ORIGIN || "").replace(/\/$/, "") ||
          window.location.origin,
        registration: {
          beforeSubmit: () => {
            beforeRegister();
            operation.startedWrite = true;
            notifyMutations();
          },
          onOutcome: (outcome) => {
            if (outcome.kind === "confirmed") rememberReceipt(owner, outcome.blockNumber);
            if (pending && (outcome.kind === "refused-before-submit" || outcome.kind === "confirmed-revert")) {
              removePendingClaim(owner, pending, storageMasterKey);
            }
          }
        },
        onEnvelopeReady: async ({ envelopeCid, claims: readyClaims }) => {
          beforeRegister();
          const record = { envelopeCid, attemptId: crypto.randomUUID(), claims: readyClaims };
          if (!savePendingClaim(owner, record, storageMasterKey)) throw new Error("legacyErrorClaimsNotSaved");
          pending = record;
        }
      });
      const confirmed = await waitForStatus(owner, result.envelopeCid, operationCurrent);
      if (!operationCurrent()) return;
      if (!confirmed) {
        report("legacyErrorActivationUnconfirmed");
        return;
      }
      if (mounted.current) push(t("legacySwitchActivated"), "success");
    } catch (error) {
      if (!operationCurrent()) return;
      await refreshStatus(owner);
      if (!operationCurrent()) return;
      if (revokedActive) {
        report("legacyErrorRearmRevoked");
        await finishRevocation(owner, beneficiaries, false);
      } else {
        report(
          error instanceof Error && error.message.startsWith("legacyError")
            ? (error.message as VaultMessageKey) : "legacyErrorActivation"
        );
      }
    } finally {
      endMutation(operation);
    }
  };

  const handleHeartbeat = async () => {
    if (!premiumActive) {
      setErrorKey("legacyErrorPremiumRequired");
      return;
    }
    if (heartbeatBusy || !ownerAddress) return;
    setHeartbeatBusy(true);
    setErrorKey(null);
    try {
      const sa = await buildSmartAccount();
      if (!contextCurrent()) return;
      const txHash = await sendHeartbeatOnChain(sa);
      if (!contextCurrent()) return;
      if (!txHash) {
        report("legacyErrorHeartbeat");
        return;
      }
      if (mounted.current) push(t("legacyHeartbeatSent"), "success");
      await refreshStatus(ownerAddress);
    } catch {
      if (contextCurrent()) report("legacyErrorHeartbeat");
    } finally {
      if (mounted.current) setHeartbeatBusy(false);
    }
  };

  const finishRevocation = async (owner: string, originalBeneficiaries: LegacyBeneficiary[], notify: boolean) => {
    if (!await waitForStatus(owner) || !contextCurrent() || observation.current?.active !== false) return;
    const pending = Object.values(loadPendingClaims(owner, storageMasterKey));
    // Keep heirs if any saved registration is still unresolved, or another tab edited the list.
    if (pending.every((record) => record.confirmed) &&
        readLocal<LegacyObservation>(OBSERVATION_KEY, owner, storageMasterKey)?.active === false &&
        JSON.stringify(loadBeneficiaries(storageMasterKey)) === JSON.stringify(originalBeneficiaries)) updateBeneficiaries([]);
    if (notify && mounted.current) push(t("legacySwitchRevoked"), "success");
  };

  const handleRevoke = async () => {
    setRevokeOpen(false);
    if (!ownerAddress) return;
    const operation = beginMutation("revoke");
    if (!operation) return;
    const owner = ownerAddress;
    setErrorKey(null);
    writeLocal(REVOKE_INTENT_KEY, owner, crypto.randomUUID(), storageMasterKey);
    try {
      const sa = await buildSmartAccount();
      if (!contextCurrent()) return;
      operation.startedWrite = true;
      notifyMutations();
      let receiptBlock: number | undefined;
      const txHash = await revokeLegacyOnChain(observeRevokeReceipt(sa, (blockNumber) => {
        receiptBlock = Number(blockNumber);
        rememberReceipt(owner, blockNumber);
      }));
      if (!txHash) {
        report("legacyErrorRevoke");
        return;
      }
      startRevokeWatch(owner, "revoke", receiptBlock);
      if (contextCurrent()) await finishRevocation(owner, beneficiaries, true);
    } catch {
      if (contextCurrent()) report("legacyErrorRevoke");
    } finally {
      endMutation(operation);
    }
  };

  // The email only announces the designation. The private claim link carries the secret that opens the envelope,
  // so the owner sends it themselves: it never travels through the mail server.
  const handleInviteEmail = async (beneficiary: LegacyBeneficiary) => {
    if (!premiumActive) {
      setErrorKey("legacyErrorPremiumRequired");
      return;
    }
    if (!ownerAddress || !beneficiary.email) return;
    const identity = vault.getSyncIdentityAccount();
    if (!identity) {
      setErrorKey("legacyErrorNoIdentity");
      return;
    }
    try {
      const message = formatProofMessage(identity.address, "legacy-invite", Date.now());
      const signature = await identity.signMessage({ message });
      const res = await fetch("/api/legacy/invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ownerAddress,
          walletAddress: identity.address,
          signature,
          message,
          beneficiary: { label: beneficiary.label, email: beneficiary.email }
        })
      });
      if (!res.ok) throw new Error(String(res.status));
      const data = (await res.json()) as { emailSent?: boolean };
      if (!mounted.current) return;
      if (data.emailSent) {
        push(t("legacyInviteSent"), "success");
      } else {
        push(t("legacyInviteNotSent"), "danger");
      }
    } catch {
      if (mounted.current) push(t("legacyErrorInvite"), "danger");
    }
  };

  const claimForBeneficiary = (beneficiary: LegacyBeneficiary): ArmLegacyClaim | null => {
    const list = mutation?.startedWrite ? [] : claims?.claims ?? [];
    if (beneficiary.email) {
      const byEmail = list.find((c) => c.email && c.email.toLowerCase() === beneficiary.email!.toLowerCase());
      if (byEmail) return byEmail;
    }
    if (beneficiary.address) {
      const byAddress = list.find((c) => c.address.toLowerCase() === beneficiary.address!.toLowerCase());
      if (byAddress) return byAddress;
    }
    return list.find((c) => c.label === beneficiary.label) ?? null;
  };

  const handleCopyClaimLink = async (claim: ArmLegacyClaim) => {
    if (!contextCurrent() || getMutation(ownerKey)?.startedWrite) return;
    const checkpoint = readCheckpoint(ownerKey, storageMasterKey);
    const floor = readReceiptFloor(ownerKey, storageMasterKey);
    if (checkpoint && (!checkpoint.active || checkpoint.envelopeCid !== claims?.envelopeCid || checkpoint.blockNumber < floor)) {
      setClaims(null);
      push(t("legacyClaimLinkMissing"), "danger");
      return;
    }
    if (!claim.claimUrl) {
      push(t("legacyErrorInvite"), "danger");
      return;
    }
    try {
      await navigator.clipboard.writeText(claim.claimUrl);
      scheduleDefaultClipboardClear();
      if (mounted.current) push(t("legacyClaimLinkCopied"), "success");
    } catch {
      if (mounted.current) push(t("legacyErrorInvite"), "danger");
    }
  };

  if (!unlocked) {
    return (
      <div data-testid="legacy-switch-panel">
        <SectionHeader title={t("legacySwitchTitle")} />
        <p className="text-sm text-vk-muted">{t("errorGeneric")}</p>
      </div>
    );
  }

  return (
    <div data-testid="legacy-switch-panel" className="flex flex-col gap-4">
      <SectionHeader title={t("legacySwitchTitle")} />
      <p className="text-sm text-vk-muted">{t("legacySwitchDescription")}</p>
      <p
        data-testid="legacy-link-notice"
        className="rounded-vk-sm border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-400"
      >
        {t("legacyLinkNotice")}
      </p>

      {!chainReady ? (
        <p
          data-testid="legacy-switch-unconfigured"
          className="rounded-vk-sm border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-400"
        >
          {t("legacySwitchUnconfigured")}
        </p>
      ) : !identityReady ? (
        <p
          data-testid="legacy-switch-no-identity"
          className="rounded-vk-sm border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-400"
        >
          {t("legacyErrorNoIdentity")}
        </p>
      ) : null}

      <div className="rounded-vk-sm border border-vk-border bg-vk-surface p-4">
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm text-vk-text">{t("legacySwitchStatusLabel")}</span>
            {statusLoading || !status ? (
              <span className="text-xs text-vk-muted">{t("legacySwitchStatusLoading")}</span>
            ) : (
              <span
                className={`rounded-vk-sm border px-2 py-0.5 text-xs font-medium ${
                  status.claimed
                    ? "border-vk-border text-vk-muted"
                    : active
                      ? "border-vk-success bg-vk-success-soft text-vk-success"
                      : "border-vk-border text-vk-muted"
                }`}
              >
                {status.claimed
                  ? t("legacyStatusClaimed")
                  : active
                    ? t("legacyStatusActive")
                    : t("legacyStatusInactive")}
              </span>
            )}
          </div>
          {!statusLoading && status && status.configured === false ? (
            <p className="text-xs text-vk-muted">{t("legacyStatusUnconfiguredApi")}</p>
          ) : null}
          {active && status?.daysRemaining != null ? (
            <p className="text-xs text-vk-muted">
              {t("legacyDaysRemaining").replace("{days}", String(status.daysRemaining))}
            </p>
          ) : null}
          {ownerAddress ? (
            <a
              data-testid="legacy-owner-link"
              href={`https://basescan.org/address/${ownerAddress}`}
              target="_blank"
              rel="noreferrer noopener"
              className="self-start text-xs text-vk-muted underline decoration-vk-border underline-offset-2 transition ease-vk hover:text-vk-text"
            >
              {t("legacyOwnerLabel")} : {ownerAddress.slice(0, 6)}…{ownerAddress.slice(-4)}
            </a>
          ) : null}
        </div>
      </div>

      {!premiumActive ? (
        <div
          data-testid={active ? "legacy-premium-readonly" : "legacy-premium-required"}
          className="rounded-vk-sm border border-vk-border bg-vk-surface p-3 text-xs text-vk-muted"
        >
          <p className="font-medium text-vk-text">
            {t(active ? "legacyPremiumExistingReadOnly" : "legacyPremiumRequired")}
          </p>
          {!active ? <p className="mt-1">{t("legacyPremiumRequiredDescription")}</p> : null}
        </div>
      ) : null}

      {active && isPlaceholderEnvelopeCid(status?.envelopeCid ?? "") ? (
        <div
          data-testid="legacy-migration-warning"
          className="flex flex-col gap-2 rounded-vk-sm border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-400"
        >
          <p>{t("legacyMigrationWarning")}</p>
          {premiumActive ? (
            <Button
              type="button"
              data-testid="legacy-migration-rearm"
              variant="accent-ink"
              onClick={() => void handleActivate(true)}
              disabled={Boolean(mutation) || statusLoading || !chainReady || !identityReady || !armable}
              className="self-start"
            >
              {t("legacyMigrationRearm")}
            </Button>
          ) : null}
        </div>
      ) : null}

      {active ? (
        <div className="flex flex-col gap-2">
          <p
            data-testid="legacy-config-locked"
            className="rounded-vk-sm border border-vk-border bg-vk-surface p-3 text-xs text-vk-muted"
          >
            {t("legacyConfigLocked")}
          </p>
          <div className="flex gap-2">
            {premiumActive ? (
              <Button variant="accent-ink"
                type="button"
                data-testid="legacy-heartbeat"
                onClick={() => void handleHeartbeat()}
                disabled={heartbeatBusy || !chainReady || !identityReady}
                className="self-start"
              >
                {heartbeatBusy ? t("legacyHeartbeatSending") : t("legacyHeartbeat")}
              </Button>
            ) : null}
            <Button
              type="button"
              data-testid="legacy-revoke"
              onClick={() => setRevokeOpen(true)}
              disabled={!canRevoke || !chainReady || !identityReady}
              variant="danger-outline"
              className="self-start"
            >
              {t("legacyRevoke")}
            </Button>
          </div>
        </div>
      ) : premiumActive ? (
        <div className="flex flex-col gap-3 rounded-vk-sm border border-vk-border bg-vk-surface p-4">
          <div className="flex flex-wrap gap-4">
            <label className="flex flex-col gap-1 text-sm text-vk-text">
              {t("legacyDelayLabel")}
              <select
                data-testid="legacy-delay"
                value={delayDays}
                onChange={(e) => setDelayDays(Number(e.target.value))}
                className="rounded-vk-sm border border-vk-border bg-vk-bg px-3 py-2 text-sm text-vk-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vk-accent"
              >
                {DELAY_OPTIONS.map((d) => (
                  <option key={d} value={d}>
                    {d} {t("legacyDaysUnit")}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm text-vk-text">
              {t("legacyGraceLabel")}
              <select
                data-testid="legacy-grace"
                value={graceDays}
                onChange={(e) => setGraceDays(Number(e.target.value))}
                className="rounded-vk-sm border border-vk-border bg-vk-bg px-3 py-2 text-sm text-vk-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vk-accent"
              >
                {GRACE_OPTIONS.map((d) => (
                  <option key={d} value={d}>
                    {d} {t("legacyDaysUnit")}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <Button variant="accent-ink"
            type="button"
            data-testid="legacy-activate"
            onClick={() => void handleActivate(false)}
            disabled={Boolean(mutation) || statusLoading || !chainReady || !identityReady || !armable}
            className="self-start"
          >
            {t("legacyActivate")}
          </Button>
        </div>
      ) : null}

      {premiumActive || active ? (
      <div className="flex flex-col gap-2">
        <SectionHeader title={t("legacyBeneficiariesTitle")} />
        <p className="text-xs text-vk-muted">{t("legacyBeneficiariesHint")}</p>
        {beneficiaries.length === 0 ? (
          <p data-testid="legacy-beneficiaries-empty" className="text-xs text-vk-muted">
            {t("legacyBeneficiariesEmpty")}
          </p>
        ) : (
          <ul className="flex flex-col gap-1.5">
            {beneficiaries.map((b) => (
              <li
                key={b.id}
                data-testid={`legacy-beneficiary-${b.id}`}
                className="flex items-center justify-between gap-2 rounded-vk-sm border border-vk-border bg-vk-surface px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-vk-text">{b.label}</p>
                  <p className="truncate text-xs text-vk-muted">{b.email ?? b.address ?? "—"}</p>
                </div>
                {premiumActive ? (
                  <div className="flex shrink-0 gap-1.5">
                    {b.email ? (
                      <Button
                        type="button"
                        data-testid={`legacy-invite-email-${b.id}`}
                        aria-label={t("legacyInviteEmail")}
                        onClick={() => void handleInviteEmail(b)}
                        variant="secondary"
                        size="xs"
                      >
                        {t("legacyInviteEmail")}
                      </Button>
                    ) : null}
                    <Button
                      type="button"
                      data-testid={`legacy-invite-link-${b.id}`}
                      aria-label={t("legacyInviteLinkCopy")}
                      onClick={() => {
                        const claim = claimForBeneficiary(b);
                        if (claim) void handleCopyClaimLink(claim);
                        else push(t("legacyClaimLinkMissing"), "danger");
                      }}
                      disabled={!claimForBeneficiary(b)}
                      variant="secondary"
                      size="xs"
                    >
                      {t("legacyInviteLinkCopy")}
                    </Button>
                    {!active ? (
                      <Button
                        type="button"
                        data-testid={`legacy-beneficiary-remove-${b.id}`}
                        aria-label={t("legacyBeneficiaryRemove")}
                        onClick={() => handleRemoveBeneficiary(b.id)}
                        disabled={mutation?.startedWrite}
                        variant="danger-outline"
                        size="xs"
                      >
                        ✕
                      </Button>
                    ) : null}
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        {!active && premiumActive ? (
          <div className="flex flex-wrap items-end gap-2">
            <label className="flex min-w-[8rem] flex-1 flex-col gap-1 text-sm text-vk-text">
              {t("legacyBeneficiaryLabel")}
              <Input
                type="text"
                data-testid="legacy-beneficiary-label"
                value={newLabel}
                onChange={(e) => {
                  setNewLabel(e.target.value);
                  setErrorKey(null);
                }}
                className="px-3 py-1.5"
              />
            </label>
            <label className="flex min-w-[10rem] flex-1 flex-col gap-1 text-sm text-vk-text">
              {t("legacyBeneficiaryEmail")}
              <Input
                type="email"
                data-testid="legacy-beneficiary-email"
                value={newEmail}
                onChange={(e) => {
                  setNewEmail(e.target.value);
                  setErrorKey(null);
                }}
                autoComplete="off"
                className="px-3 py-1.5"
              />
            </label>
            <label className="flex min-w-[14rem] flex-[2] flex-col gap-1 text-sm text-vk-text">
              {t("legacyBeneficiaryAddress")}
              <Input
                type="text"
                data-testid="legacy-beneficiary-address"
                value={newAddress}
                onChange={(e) => {
                  setNewAddress(e.target.value);
                  setErrorKey(null);
                }}
                placeholder="0x…"
                spellCheck={false}
                className="px-3 py-1.5 font-mono"
              />
            </label>
            <Button
              type="button"
              data-testid="legacy-beneficiary-add"
              onClick={handleAddBeneficiary}
              disabled={mutation?.startedWrite || !beneficiaryFormValid}
              variant="secondary"
              size="sm"
            >
              {t("legacyBeneficiaryAdd")}
            </Button>
            {beneficiaryFormError ? (
              <p role="alert" data-testid="legacy-beneficiary-form-error" className="w-full text-xs text-vk-destructive">
                {t(beneficiaryFormError)}
              </p>
            ) : null}
          </div>
        ) : null}
      </div>
      ) : null}

      {claims && !mutation?.startedWrite && claims.claims.length > 0 ? (
        <div className="flex flex-col gap-2">
          <SectionHeader title={t("legacyClaimsTitle")} />
          <p className="text-xs text-vk-muted">{t("legacyClaimsHint")}</p>
          <p
            data-testid="legacy-link-notice-share"
            className="rounded-vk-sm border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-400"
          >
            {t("legacyLinkNotice")}
          </p>
          <ul className="flex flex-col gap-1.5">
            {claims.claims.map((claim) => (
              <li
                key={claim.address}
                data-testid={`legacy-claim-${claim.address}`}
                className="flex items-center justify-between gap-2 rounded-vk-sm border border-vk-border bg-vk-surface px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-vk-text">{claim.label}</p>
                  <p className="truncate text-xs text-vk-muted">{claim.email ?? claim.claimUrl}</p>
                </div>
                <Button
                  type="button"
                  data-testid={`legacy-claim-copy-${claim.address}`}
                  aria-label={t("legacyClaimLinkCopy")}
                  onClick={() => void handleCopyClaimLink(claim)}
                  variant="secondary"
                  size="xs"
                  className="shrink-0"
                >
                  {t("legacyClaimLinkCopy")}
                </Button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {mutation ? (
        <p role="status" className="text-sm text-vk-muted">
          {t(mutation.kind === "revoke" ? "legacyRevoking" : "legacyActivating")}
        </p>
      ) : null}

      {errorKey ? (
        <p role="alert" data-testid="legacy-switch-error" className="text-sm text-vk-destructive">
          {t(errorKey)}
        </p>
      ) : null}

      <ConfirmDialog
        open={revokeOpen}
        title={t("legacyRevokeTitle")}
        body={t("legacyRevokeBody")}
        confirmLabel={t("legacyRevoke")}
        cancelLabel={t("cancel")}
        destructive
        confirmTestId="legacy-revoke-confirm"
        onConfirm={() => void handleRevoke()}
        onCancel={() => setRevokeOpen(false)}
      />
    </div>
  );
}
