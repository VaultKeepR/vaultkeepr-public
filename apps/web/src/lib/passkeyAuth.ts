
























export const PASSKEY_SIG_PREFIX = "0xpasskey";






export function isPasskeyFormatSignature(signature: string | null | undefined): boolean {
  return typeof signature === "string" && signature.startsWith(PASSKEY_SIG_PREFIX);
}













export function verifyPasskeySignature(
_walletAddressLower: string,
signature: string)
: boolean {
  if (!isPasskeyFormatSignature(signature)) return false;


  if (process.env.ENABLE_PASSKEY_AUTH === "1") {
    console.warn(
      "[passkeyAuth] ENABLE_PASSKEY_AUTH=1 ignored for legacy 0xpasskey format. " +
      "Use the new PRF-derived ECDSA path (verifyPasskeyEcdsaSignature)."
    );
  } else if (process.env.NODE_ENV !== "test") {
    console.warn(
      "[passkeyAuth] Legacy 0xpasskey signature rejected. Caller must migrate " +
      "to WebAuthn PRF-derived stealth signer (see docs/AUDIT_PLAN_2026-05.md)."
    );
  }

  return false;
}





import { recoverMessageAddress } from "viem";
import {
  getPasskeyBinding,
  registerPasskeyBinding,
  type PasskeyBinding } from
"./passkeyBindings";

export interface PasskeyEcdsaVerifyOpts {






  serverStoredCidForSynthetic?: string | null;

  clientExpectedCid?: string | null;

  cidAtBinding?: string;
}

export interface PasskeyEcdsaVerifyResult {
  ok: boolean;

  stealthAddress?: string;

  registered?: boolean;

  error?: string;
}


















export async function verifyPasskeyEcdsaSignature(
syntheticAddressLower: string,
signature: string,
message: string,
opts: PasskeyEcdsaVerifyOpts = {})
: Promise<PasskeyEcdsaVerifyResult> {
  const synthetic = syntheticAddressLower.trim().toLowerCase();
  if (!/^0x[0-9a-f]{40}$/.test(synthetic)) {
    return { ok: false, error: "invalid synthetic address" };
  }
  if (!signature || !signature.startsWith("0x") || signature.length < 132) {

    return { ok: false, error: "invalid signature format" };
  }


  let recovered: string;
  try {
    recovered = (
    await recoverMessageAddress({
      message,
      signature: signature as `0x${string}`
    })).
    toLowerCase();
  } catch {
    return { ok: false, error: "signature recovery failed" };
  }


  const existing: PasskeyBinding | null = getPasskeyBinding(synthetic);
  if (existing) {
    if (existing.stealthAddress.toLowerCase() === recovered) {
      return { ok: true, stealthAddress: recovered };
    }
    return {
      ok: false,
      error: "stealth address mismatch with stored binding"
    };
  }


  const serverCid = opts.serverStoredCidForSynthetic?.trim();
  const clientCid = opts.clientExpectedCid?.trim();
  if (serverCid) {
    if (!clientCid) {
      return {
        ok: false,
        error: "binding requires expectedCid (existing CID found)"
      };
    }
    if (clientCid !== serverCid) {
      return {
        ok: false,
        error: "expectedCid mismatch (anti-squat protection)"
      };
    }
  }


  const reg = registerPasskeyBinding({
    syntheticAddress: synthetic,
    stealthAddress: recovered,
    cidAtBinding: opts.cidAtBinding ?? serverCid ?? undefined
  });
  if (!reg.ok) {
    return { ok: false, error: reg.error };
  }

  return { ok: true, stealthAddress: recovered, registered: true };
}

/**
 * Enabled-gated passkey verification helpers. The caller passes the mode
 * decision as a boolean; the early return happens before the verification
 * call so the same fail-closed check is explicit and easy to follow.
 */
export function verifyPasskeySignatureIf(
  enabled: boolean,
  walletAddressLower: string,
  signature: string
): boolean {
  if (!enabled) return false;
  return verifyPasskeySignature(walletAddressLower, signature);
}

export async function verifyPasskeyEcdsaIf(
  enabled: boolean,
  syntheticAddressLower: string,
  signature: string,
  message: string,
  opts: PasskeyEcdsaVerifyOpts = {}
): Promise<PasskeyEcdsaVerifyResult> {
  if (!enabled) return { ok: false, error: "verification not requested" };
  return verifyPasskeyEcdsaSignature(syntheticAddressLower, signature, message, opts);
}
