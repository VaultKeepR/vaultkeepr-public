import { recoverMessageAddress } from "viem";
import { autosaveDelegationVerifyMessages } from "./walletDelegationMessages";
import { isPasskeyFormatSignature, verifyPasskeySignature } from "./passkeyAuth";
import { getPasskeyBinding } from "./passkeyBindings";

export interface VerifyDelegationOpts {










  authType?: string;
}

export async function verifyAutosaveDelegationSignature(
walletAddressLower: string,
delegationSignature: string,
sessionId: string,
expiryTimestamp: number,
opts: VerifyDelegationOpts = {})
: Promise<boolean> {
  if (Date.now() >= expiryTimestamp * 1000) {
    console.warn("[verifyDelegation] expired for", walletAddressLower.slice(0, 10));
    return false;
  }
  const sig = delegationSignature.trim();
  const want = walletAddressLower.trim().toLowerCase();


  if (isPasskeyFormatSignature(sig)) {
    return verifyPasskeySignature(want, sig);
  }




  if (opts.authType === "passkey-ecdsa") {
    const binding = getPasskeyBinding(want);
    if (binding) {
      const expectedStealth = binding.stealthAddress.toLowerCase();
      for (const message of autosaveDelegationVerifyMessages(sessionId, expiryTimestamp)) {
        try {
          const recovered = await recoverMessageAddress({ message, signature: sig as `0x${string}` });
          if (recovered.toLowerCase() === expectedStealth) return true;
        } catch {
          continue;
        }
      }

    }

  }


  for (const message of autosaveDelegationVerifyMessages(sessionId, expiryTimestamp)) {
    try {
      const recovered = await recoverMessageAddress({ message, signature: sig as `0x${string}` });
      console.log("[verifyDelegation] EOA check:", { want: want.slice(0, 12), recovered: recovered.toLowerCase().slice(0, 12), match: recovered.toLowerCase() === want });
      if (recovered.toLowerCase() === want) return true;
    } catch (e: any) {
      console.warn("[verifyDelegation] recovery error:", e?.message?.slice(0, 60));
      continue;
    }
  }
  console.warn("[verifyDelegation] all checks failed for", want.slice(0, 12));
  return false;
}