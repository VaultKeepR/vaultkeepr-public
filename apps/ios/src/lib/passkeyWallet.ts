import { Wallet } from "ethers";
import { hkdf } from "@noble/hashes/hkdf.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import { secp256k1 } from "@noble/curves/secp256k1.js";

export interface StealthSigner {
  stealthAddress: string;
  signMessage: (message: string) => Promise<string>;
}

export async function getStealthSignerFromPasskey(prfSecretString: string): Promise<StealthSigner> {
  const prfSecret = new TextEncoder().encode(prfSecretString);
  const HKDF_INFO = new TextEncoder().encode("vk-stealth-signing-v1");
  const keyMaterial = hkdf(sha256, prfSecret, undefined, HKDF_INFO, 32);

  const N = secp256k1.Point.CURVE().n;
  const ONE = BigInt(1);
  const asBigInt = BigInt("0x" + bytesToHex(keyMaterial));
  const reduced = asBigInt % (N - ONE) + ONE;
  let hex = reduced.toString(16);
  while (hex.length < 64) hex = "0" + hex;

  const wallet = new Wallet(`0x${hex}`);
  return {
    stealthAddress: wallet.address,
    signMessage: (message: string) => wallet.signMessage(message)
  };
}