import { normalizeAndValidateAddress } from "@/lib/cors";
import { checkDatedOwnerProof, OWNER_ACTIONS } from "@/lib/ownerProof";
import { hasLegacyPremium, LEGACY_PREMIUM_REQUIRED_ERROR } from "@/lib/legacyPremium";

export type LegacyOwnerAction = "legacyInvite" | "legacyInviteToken" | "legacyClaimInvite";

/**
 * Vérifie la preuve datée du signataire pour une action d'héritage et le palier payant
 * du propriétaire ou du signataire. Une preuve refusée ne passe jamais par un chemin legacy.
 */
export async function authorizeLegacyOwnerAction(params: {
  ownerAddress: string;
  walletAddress?: string;
  signature?: string;
  message?: string;
  action: LegacyOwnerAction;
}): Promise<{ ok: true; owner: string; signer: string } | { ok: false; status: number; error: string }> {
  const owner = normalizeAndValidateAddress(params.ownerAddress);
  if (!owner) return { ok: false, status: 400, error: "Invalid owner address" };
  const signer = normalizeAndValidateAddress(params.walletAddress || params.ownerAddress);
  if (!signer) return { ok: false, status: 400, error: "Invalid signer address" };
  const signature = (params.signature || "").trim();
  const message = (params.message || "").trim();
  if (!signature || !message) return { ok: false, status: 403, error: "preuve requise" };
  const proof = await checkDatedOwnerProof({
    owner: signer,
    signature,
    message,
    allowed: OWNER_ACTIONS[params.action],
  });
  if (!proof.ok) return { ok: false, status: 403, error: "preuve invalide" };
  if (!hasLegacyPremium(owner, signer)) {
    return { ok: false, status: 403, error: LEGACY_PREMIUM_REQUIRED_ERROR };
  }
  return { ok: true, owner, signer };
}
