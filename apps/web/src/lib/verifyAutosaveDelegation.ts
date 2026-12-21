import { recoverMessageAddress } from "viem";
import { autosaveDelegationVerifyMessages } from "./walletDelegationMessages";
import { isPasskeyFormatSignature, verifyPasskeySignatureIf } from "./passkeyAuth";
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
  const messages = autosaveDelegationVerifyMessages(sessionId, expiryTimestamp);
  const passkeyOk = verifyPasskeySignatureIf(isPasskeyFormatSignature(sig), want, sig);
  if (passkeyOk) return true;

  if (opts.authType === "passkey-ecdsa") {
    const binding = getPasskeyBinding(want);
    if (binding) {
      const expectedStealth = binding.stealthAddress.toLowerCase();
      for (const message of messages) {
        try {
          const recovered = await recoverMessageAddress({ message, signature: sig as `0x${string}` });
          if (recovered.toLowerCase() === expectedStealth) return true;
        } catch {
          continue;
        }
      }

    }

  }


  for (const message of messages) {
    try {
      const recovered = await recoverMessageAddress({ message, signature: sig as `0x${string}` });
      if (recovered.toLowerCase() === want) return true;
    } catch {
      continue;
    }
  }
  console.warn("[verifyDelegation] all checks failed for", want.slice(0, 12));
  return false;
}