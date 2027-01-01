import {
  IdentityStorageError,
  MIN_IDENTITY_PASSPHRASE_LENGTH,
  type IdentityStoreOptions,
  type PassphrasePurpose
} from "./identity";
import { clackPrompter, interactiveTTY, type Prompter } from "./prompts";
import type { CliIO } from "./ui";

/**
 * Masked identity-passphrase prompt for the human CLI. `create` asks twice and
 * refuses a mismatch; `unlock` asks once. The secret is never echoed.
 */
export async function promptIdentityPassphrase(
  prompter: Prompter,
  purpose: PassphrasePurpose
): Promise<string> {
  if (purpose === "unlock") {
    return await prompter.secret({ message: "Identity passphrase" });
  }
  const first = await prompter.secret({
    message: `New identity passphrase (minimum ${MIN_IDENTITY_PASSPHRASE_LENGTH} characters)`
  });
  if (first.length < MIN_IDENTITY_PASSPHRASE_LENGTH) {
    throw new IdentityStorageError(
      "passphrase-weak",
      `identity passphrase must be at least ${MIN_IDENTITY_PASSPHRASE_LENGTH} characters`
    );
  }
  const confirmation = await prompter.secret({ message: "Confirm identity passphrase" });
  if (first !== confirmation) {
    throw new IdentityStorageError("passphrase-mismatch", "identity passphrases do not match");
  }
  return first;
}

export interface CliIdentityOptionsInput {
  identity?: IdentityStoreOptions;
  env?: NodeJS.ProcessEnv;
  io?: CliIO;
  prompter?: Prompter;
}

/**
 * Builds the identity-store options for a CLI command: environment variables
 * stay authoritative, migration notices go to stderr, and an interactive
 * prompt is enabled only on a real TTY (or an injected interactive prompter).
 */
export function cliIdentityOptions(input: CliIdentityOptionsInput = {}): IdentityStoreOptions {
  const env = input.env ?? process.env;
  const options: IdentityStoreOptions = {
    ...(input.identity ?? {}),
    env: input.identity?.env ?? env
  };
  const io = input.io;
  if (options.onNotice === undefined && io !== undefined) {
    options.onNotice = (message) => io.err(`${message}\n`);
  }
  if (options.passphrase === undefined && options.getPassphrase === undefined) {
    const prompter =
      input.prompter ?? (interactiveTTY() ? clackPrompter() : undefined);
    if (prompter?.interactive) {
      options.getPassphrase = (purpose) => promptIdentityPassphrase(prompter, purpose);
    }
  }
  return options;
}
