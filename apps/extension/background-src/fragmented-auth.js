// Signs the fixed Shamir setup authentication message with the session account owner.
// The server verifies either the EOA alone or the smart-account owner with the claimed smart account.
export function formatFragmentedSetupMessage(walletAddress) {
  return `VaultKeepR Fragmented Setup:${String(walletAddress).toLowerCase()}`;
}

export async function fragmentedSetupAuth(getSecretKey, getSmartAccountAddress, signerFromKey) {
  try {
    const secretKey = await getSecretKey();
    if (!secretKey) return { ok: false, error: "locked" };
    const hw = await signerFromKey(secretKey);
    if (!hw?.address || typeof hw.signMessage !== "function") return { ok: false, error: "locked" };
    const smart = await getSmartAccountAddress();
    const walletAddress = String(smart || hw.address).toLowerCase();
    const signature = await hw.signMessage({
      message: formatFragmentedSetupMessage(walletAddress)
    });
    if (!smart) return { ok: true, walletAddress, signature };
    return { ok: true, walletAddress, ownerAddress: hw.address, signature };
  } catch {
    return { ok: false, error: "failed" };
  }
}


export async function fragmentedRecoveryAaAddress({
  getSmartAccountAddress,
  getStoredAaAddress,
  getSecretKey,
  signerFromKey,
  computeSmartAccountAddress
}) {
  try {
    const identityAa = await getSmartAccountAddress();
    if (identityAa) return { ok: true, aaAddress: String(identityAa) };
    const storedAa = await getStoredAaAddress();
    if (storedAa) return { ok: true, aaAddress: String(storedAa) };
    const secretKey = await getSecretKey();
    if (!secretKey) return { ok: true, aaAddress: null };
    const hw = await signerFromKey(secretKey);
    if (!hw?.address) return { ok: true, aaAddress: null };
    const computed = await computeSmartAccountAddress(hw);
    return { ok: true, aaAddress: computed ? String(computed) : null };
  } catch {
    return { ok: false, aaAddress: null };
  }
}
