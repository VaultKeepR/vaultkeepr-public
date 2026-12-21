import { describe, it, expect } from "vitest";
import { vaultReducer, initialVaultState } from "../state";
import { createEmptyVault } from "@vaultkeepr/core";

const vault = createEmptyVault();

describe("vaultReducer", () => {
  it("boots to locked when a vault is stored", () => {
    const s = vaultReducer(initialVaultState(), { type: "BOOT_DONE", hasVault: true });
    expect(s.status).toBe("locked");
  });

  it("boots to no-vault when nothing stored", () => {
    const s = vaultReducer(initialVaultState(), { type: "BOOT_DONE", hasVault: false });
    expect(s.status).toBe("no-vault");
  });

  it("pairing cancelled returns to locked if vault exists, no-vault otherwise", () => {
    const locked = vaultReducer(initialVaultState(), { type: "BOOT_DONE", hasVault: true });
    const pairing = vaultReducer(locked, { type: "START_PAIRING" });
    expect(pairing.status).toBe("pairing");
    expect(vaultReducer(pairing, { type: "PAIRING_CANCELLED" }).status).toBe("locked");

    const fresh = vaultReducer(initialVaultState(), { type: "BOOT_DONE", hasVault: false });
    const pairing2 = vaultReducer(fresh, { type: "START_PAIRING" });
    expect(vaultReducer(pairing2, { type: "PAIRING_CANCELLED" }).status).toBe("no-vault");
  });

  it("unlocked event carries the vault and unlocks", () => {
    const locked = vaultReducer(initialVaultState(), { type: "BOOT_DONE", hasVault: true });
    const s = vaultReducer(locked, { type: "UNLOCKED", vault });
    expect(s.status).toBe("unlocked");
    expect(s.vault).toBe(vault);
  });

  it("created and imported converge to unlocked", () => {
    const fresh = vaultReducer(initialVaultState(), { type: "BOOT_DONE", hasVault: false });
    expect(vaultReducer(fresh, { type: "VAULT_CREATED", vault }).status).toBe("unlocked");
    expect(vaultReducer(fresh, { type: "VAULT_IMPORTED", vault }).status).toBe("unlocked");
  });

  it("saved event keeps status and replaces the vault", () => {
    const unlocked = vaultReducer(initialVaultState(), { type: "UNLOCKED", vault });
    const next = createEmptyVault();
    const s = vaultReducer(unlocked, { type: "VAULT_SAVED", vault: next });
    expect(s.status).toBe("unlocked");
    expect(s.vault).toBe(next);
    expect(s.hasStoredVault).toBe(true);
  });

  it("locked event drops the in-memory vault", () => {
    const unlocked = vaultReducer(initialVaultState(), { type: "UNLOCKED", vault });
    const s = vaultReducer(unlocked, { type: "LOCKED" });
    expect(s.status).toBe("locked");
    expect(s.vault).toBeNull();
  });

  it("error keeps current status and sets error", () => {
    const locked = vaultReducer(initialVaultState(), { type: "BOOT_DONE", hasVault: true });
    const s = vaultReducer(locked, { type: "ERROR", error: "bad password" });
    expect(s.status).toBe("locked");
    expect(s.error).toBe("bad password");
  });
});
