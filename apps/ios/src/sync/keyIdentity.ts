import { getHiddenWalletFromSecretKey } from "@vaultkeepr/core";

/** The account's signing identity: the wallet derived from its secret key. Nothing else. */
export type KeyIdentity = { address: string; signMessage(args: { message: string }): Promise<string> };

/** Raised when no secret key is readable on this device. There is no fallback to a password-derived identity. */
export class MissingKeyError extends Error {
  constructor() {
    super("no secret key readable on this device");
    this.name = "MissingKeyError";
  }
}

export async function identityFromKey(secretKey: string | null | undefined): Promise<KeyIdentity> {
  if (!secretKey) throw new MissingKeyError();
  return getHiddenWalletFromSecretKey(secretKey);
}
