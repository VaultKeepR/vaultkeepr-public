import { parseVault, type Vault } from "@vaultkeepr/core";
import { configPaths, ensurePrivateDir, type VaultkeeprPaths } from "./config";
import {
  identityFromPairPayload,
  prepareIdentityStorage,
  saveIdentity,
  type IdentityStorageKind,
  type IdentityStoreOptions,
  type PairedIdentity
} from "./identity";
import { cliIdentityOptions } from "./identity-cli";
import { renderTerminalQr } from "./qr";
import { saveLocalVault } from "./vault-store";
import {
  createPairTransport,
  DEFAULT_API_BASE,
  newPairKeypair,
  openPairPayload,
  pairUri,
  type FetchLike,
  type PairStatus
} from "./transport";
import { clackPrompter, interactiveTTY, type Prompter } from "./prompts";
import { defaultIO, palette, type CliIO } from "./ui";

export interface PairCommandOptions {
  apiBase?: string;
  configDir?: string;
  paths?: VaultkeeprPaths;
  fetchImpl?: FetchLike;
  io?: CliIO;
  renderQr?: (uri: string) => Promise<string>;
  pollIntervalMs?: number;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  deviceName?: string;
  /** Overrides the whole wait loop (tests): returns the completed status. */
  awaitPayload?: (sessionId: string) => Promise<PairStatus>;
  /** Environment source for VK_CONFIG_DIR / identity storage settings. */
  env?: NodeJS.ProcessEnv;
  /** Keychain / passphrase overrides (tests, non-TTY automation). */
  identity?: IdentityStoreOptions;
  /** Injected passphrase prompt (tests). */
  prompter?: Prompter;
}

function storageDescription(kind: IdentityStorageKind): string {
  return kind === "os-keychain" ? "OS keychain" : "encrypted with the identity passphrase";
}

function formatClock(ms: number): string {
  return new Date(ms).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });
}

function vaultFromPairPayload(vault: unknown): Vault {
  if (typeof vault !== "object" || vault === null) {
    throw new Error("pair payload carries no vault");
  }
  return parseVault(JSON.stringify(vault));
}

/**
 * `vaultkeepr pair`: generates an ephemeral P256 pair, shows the `vk-pair://`
 * URI as a large QR, waits for the phone to send the sealed vault, decrypts it
 * and stores the identity (600) plus the local vault. No password is typed in
 * the terminal: the phone sends it sealed to this session's key.
 */
export async function runPair(options: PairCommandOptions = {}): Promise<number> {
  const io = options.io ?? defaultIO;
  const now = options.now ?? Date.now;
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const pollIntervalMs = options.pollIntervalMs ?? 1500;
  const apiBase = options.apiBase ?? DEFAULT_API_BASE;
  const paths = options.paths ?? configPaths(options.configDir);
  const renderQr = options.renderQr ?? renderTerminalQr;
  const fetchImpl = options.fetchImpl ?? (globalThis.fetch as unknown as FetchLike);
  const deviceName = options.deviceName ?? `vaultkeepr (${process.platform})`;
  const colors = palette(Boolean(process.stdout.isTTY) && process.env.NO_COLOR === undefined);

  // Resolve the storage mode before opening a pair session: a headless machine
  // with no keychain and no passphrase must fail now, not after the phone has
  // sent the vault.
  const identityOptions = cliIdentityOptions({
    identity: options.identity,
    env: options.env,
    io,
    prompter: options.prompter
  });
  let identitySaveOptions: IdentityStoreOptions;
  try {
    identitySaveOptions = await prepareIdentityStorage(identityOptions);
  } catch (error) {
    io.err(`error: ${error instanceof Error ? error.message : String(error)}\n`);
    return 1;
  }

  const transport = createPairTransport(apiBase, fetchImpl);
  const keypair = newPairKeypair();

  let session;
  try {
    session = await transport.createSession(keypair.publicKeyHex, deviceName);
  } catch (error) {
    io.err(`error: ${error instanceof Error ? error.message : String(error)}\n`);
    return 1;
  }

  const uri = pairUri(session.sessionId, keypair.publicKeyHex);
  io.out(`${colors.bold("VaultKeepR")} — pairing this terminal\n\n`);
  io.out(`${colors.cyan("1.")} On the phone: ${colors.bold("VaultKeepR → Settings → Pair a terminal")}\n`);
  io.out(`${colors.cyan("2.")} Scan this code, then confirm the vault transfer\n\n`);
  const qr = await renderQr(uri);
  io.out(qr);
  io.out(`${colors.dim("QR unreadable? Enter the URI:")} ${uri}\n`);
  io.out(`${colors.dim(`API: ${apiBase} · session valid until ${formatClock(session.expiresAt)}`)}\n\n`);

  const spinner = interactiveTTY()
    ? clackPrompter().spinner()
    : { start: () => {}, stop: () => {}, error: () => {} };
  spinner.start("Waiting for the vault sent by the phone…");
  let status: PairStatus;
  try {
    if (options.awaitPayload) {
      status = await options.awaitPayload(session.sessionId);
    } else {
      status = await pollForPayload(transport, session.sessionId, session.expiresAt, {
        pollIntervalMs,
        now,
        sleep
      });
    }
  } catch (error) {
    spinner.stop();
    io.err(`error: ${error instanceof Error ? error.message : String(error)}\n`);
    return 1;
  }
  spinner.stop();

  let identity: PairedIdentity;
  let vault: Vault;
  try {
    const payload = openPairPayload(status, keypair);
    identity = await identityFromPairPayload(payload, {
      apiBase,
      deviceName,
      pairedAt: now()
    });
    vault = vaultFromPairPayload(payload.vault);
  } catch (error) {
    io.err(`error: ${error instanceof Error ? error.message : String(error)}\n`);
    return 1;
  }

  let storageKind: IdentityStorageKind;
  try {
    await ensurePrivateDir(paths.dir);
    storageKind = await saveIdentity(paths.identityPath, identity, identitySaveOptions);
    await saveLocalVault(paths.vaultPath, identity, { vault, base: null }, now());
  } catch (error) {
    io.err(`error: ${error instanceof Error ? error.message : String(error)}\n`);
    return 1;
  }

  const short = `${identity.address.slice(0, 6)}…${identity.address.slice(-4)}`;
  io.out(`${colors.green("✓")} Paired: ${colors.bold(short)} · ${vault.entries.length} ${vault.entries.length === 1 ? "entry" : "entries"}\n`);
  io.out(`${colors.dim(`Identity and vault in ${paths.dir} (700/600). Identity secrets: ${storageDescription(storageKind)}. Continuous sync: \`vaultkeepr sync\`.`)}\n`);
  return 0;
}

async function pollForPayload(
  transport: ReturnType<typeof createPairTransport>,
  sessionId: string,
  expiresAt: number,
  options: { pollIntervalMs: number; now: () => number; sleep: (ms: number) => Promise<void> }
): Promise<PairStatus> {
  for (;;) {
    if (options.now() > expiresAt) {
      throw new Error("pairing session expired, no vault received");
    }
    const status = await transport.pollStatus(sessionId);
    if (status === null) {
      throw new Error("pairing session expired or already consumed");
    }
    if (status.completed) return status;
    await options.sleep(options.pollIntervalMs);
  }
}