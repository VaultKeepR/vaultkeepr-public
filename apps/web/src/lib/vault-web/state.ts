import type { Vault } from "@vaultkeepr/core";

export type VaultStatus = "boot" | "no-vault" | "pairing" | "locked" | "unlocked";
export type VaultEntryKind = "created" | "pair-import" | "join-code" | "unlocked";

export interface VaultState {
  status: VaultStatus;
  vault: Vault | null;
  error: string | null;
  hasStoredVault?: boolean;
  entryKind?: VaultEntryKind;
}

export type VaultEvent =
  | { type: "BOOT_DONE"; hasVault: boolean }
  | { type: "START_PAIRING" }
  | { type: "PAIRING_CANCELLED" }
  | { type: "VAULT_IMPORTED"; vault: Vault; source?: "pair-import" | "join-code" }
  | { type: "VAULT_CREATED"; vault: Vault }
  | { type: "VAULT_SAVED"; vault: Vault }
  | { type: "LOCKED" }
  | { type: "UNLOCKED"; vault: Vault }
  | { type: "ERROR"; error: string };

export function initialVaultState(): VaultState {
  return { status: "boot", vault: null, error: null };
}

export function vaultReducer(state: VaultState, event: VaultEvent): VaultState {
  switch (event.type) {
    case "BOOT_DONE":
      return event.hasVault
        ? { status: "locked", vault: null, error: null, hasStoredVault: true }
        : { status: "no-vault", vault: null, error: null, hasStoredVault: false };
    case "START_PAIRING":
      return { ...state, status: "pairing", error: null };
    case "PAIRING_CANCELLED":
      return {
        ...state,
        status: state.hasStoredVault === true || state.vault !== null ? "locked" : "no-vault",
        error: null
      };
    case "VAULT_IMPORTED":
      return {
        status: "unlocked",
        vault: event.vault,
        error: null,
        hasStoredVault: true,
        entryKind: event.source === "join-code" ? "join-code" : "pair-import"
      };
    case "VAULT_CREATED":
      return { status: "unlocked", vault: event.vault, error: null, hasStoredVault: true, entryKind: "created" };
    case "VAULT_SAVED":
      return { ...state, vault: event.vault, hasStoredVault: true };
    case "LOCKED":
      return {
        status: "locked",
        vault: null,
        error: null,
        hasStoredVault: state.hasStoredVault === true
      };
    case "UNLOCKED":
      return { status: "unlocked", vault: event.vault, error: null, hasStoredVault: true, entryKind: "unlocked" };
    case "ERROR":
      return { ...state, error: event.error };
  }
}
