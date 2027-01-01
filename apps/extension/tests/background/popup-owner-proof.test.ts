import { describe, it, expect, vi } from "vitest";
import { popupOwnerProof, POPUP_PROOF_ACTIONS } from "../../background-src/popup-proof.js";

const ADDRESS = "0x" + "ab".repeat(20);

describe("popupOwnerProof: the actions the popup may ask a proof for", () => {
  it("are the cloud, unpin, legacy and licence actions", () => {
    expect([...POPUP_PROOF_ACTIONS].sort()).toEqual(["cloud-delete", "cloud-upload", "legacy-beneficiaries", "legacy-envelope", "legacy-invite", "licence", "unpin", "upload"]);
  });

  it("signs a legacy-invite proof for the wallet address", async () => {
    const ownerProof = vi.fn(async (address: string, action: string) => ({ signature: "0xs", message: `VaultKeepR:${address}:${action}:1` }));
    const r = await popupOwnerProof(ADDRESS, "legacy-invite", ownerProof);
    expect(r).toEqual({ ok: true, signature: "0xs", message: `VaultKeepR:${ADDRESS}:legacy-invite:1` });
    expect(ownerProof).toHaveBeenCalledWith(ADDRESS, "legacy-invite");
  });

  it("signs an allowed action for the account in the session", async () => {
    const ownerProof = vi.fn(async (address: string, action: string) => ({ signature: "0xs", message: `VaultKeepR:${address}:${action}:1` }));
    const r = await popupOwnerProof(ADDRESS, "cloud-upload", ownerProof);
    expect(r).toEqual({ ok: true, signature: "0xs", message: `VaultKeepR:${ADDRESS}:cloud-upload:1` });
    expect(ownerProof).toHaveBeenCalledWith(ADDRESS, "cloud-upload");
  });

  it("refuses any other action, and signs nothing", async () => {
    const ownerProof = vi.fn(async () => ({ signature: "0xs", message: "m" }));
    for (const action of ["alias-list", "alias-create", "read", "publish", ""]) {
      const r = await popupOwnerProof(ADDRESS, action, ownerProof);
      expect(r.ok).toBe(false);
    }
    expect(ownerProof).not.toHaveBeenCalled();
  });

  it("answers locked when no key is in the session", async () => {
    const ownerProof = vi.fn(async () => null);
    expect(await popupOwnerProof(ADDRESS, "unpin", ownerProof)).toEqual({ ok: false, error: "locked" });
  });
});
