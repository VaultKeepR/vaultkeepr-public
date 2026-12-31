// The actions the popup may ask a proof for. Any other action would make the background a signing oracle.
// The popup's cloud calls, the unpin, its legacy calls (the upload of the beneficiaries file, its store and the invite),
// and the licence read. 'upload' and 'licence' add no capability: the background already performs them for the same account.
export const POPUP_PROOF_ACTIONS = Object.freeze(["cloud-upload", "cloud-delete", "unpin", "upload", "legacy-beneficiaries", "legacy-invite", "legacy-envelope", "licence"]);

// ownerProof(address, action) is the account's own proof (null when the key is not in the session).
export async function popupOwnerProof(address, action, ownerProof) {
  if (!POPUP_PROOF_ACTIONS.includes(action)) return { ok: false, error: "action refusée" };
  const proof = await ownerProof(address, action);
  if (!proof) return { ok: false, error: "locked" };
  return { ok: true, signature: proof.signature, message: proof.message };
}
