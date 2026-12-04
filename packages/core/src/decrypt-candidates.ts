import { decryptVault } from "./crypto";
import type { EncryptedVault } from "./types";

/**
 * One way of deriving the key that may open a vault: the stored secret key, the typed
 * password through the WebView, the password through JS, a legacy signature, and so on.
 */
export interface DecryptCandidate {
  label: string;
  deriveKey: () => Promise<Uint8Array> | Uint8Array;
}

export interface DecryptAttemptFailure {
  label: string;
  message: string;
}

/**
 * True when a decryption failure means "this password is not the one this vault was sealed
 * with", as opposed to a file this build cannot read. A wrong password can only fail on the
 * commitment or on the AEAD tag, and each spells its own message; anything else is the file,
 * and telling a user "wrong password" for a malformed backup would send them down the wrong
 * road (see the local-backup gate in the extension).
 */
export function isWrongPasswordError(error: unknown): boolean {
  const message = String((error as {message?: unknown})?.message ?? error ?? "");
  return /invalid commitment|invalid tag/i.test(message);
}

export class DecryptCandidatesError extends Error {
  constructor(
    readonly sawInvalidCommitment: boolean,
    readonly failures: DecryptAttemptFailure[])
  {
    super(sawInvalidCommitment ? "Invalid commitment" : "No candidate key opened the vault");
    this.name = "DecryptCandidatesError";
  }
}

/**
 * Walks the candidates in order and returns the parse result of the first one that opens
 * the vault. A failed attempt never stops the list, not even "Invalid commitment": the
 * next candidate key may be the right one and the commitment is only checked once a key
 * decrypts. This loop used to be copied in the iOS, Android and extension clients, where a
 * fix applied to one copy silently left the others behind.
 */
export async function decryptWithCandidates<T>(
  encrypted: EncryptedVault,
  candidates: DecryptCandidate[],
  parse: (plaintext: string | Uint8Array, label: string) => T,
  onAttemptFailed?: (failure: DecryptAttemptFailure, error: Error) => void)
: Promise<T> {
  const failures: DecryptAttemptFailure[] = [];
  let sawInvalidCommitment = false;

  for (const candidate of candidates) {
    try {
      const key = await candidate.deriveKey();
      const plaintext = decryptVault(encrypted, key);
      return parse(plaintext, candidate.label);
    } catch (e) {
      const error = e instanceof Error ? e : new Error(String(e));
      const failure = { label: candidate.label, message: error.message };
      failures.push(failure);
      if (error.message.includes("Invalid commitment")) sawInvalidCommitment = true;
      onAttemptFailed?.(failure, error);
    }
  }

  throw new DecryptCandidatesError(sawInvalidCommitment, failures);
}
