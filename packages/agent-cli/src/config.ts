import { existsSync, renameSync } from "node:fs";
import { chmod, mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { homedir } from "node:os";

/** Directory holding the agent key, the mandate and the read journal. */
export const CONFIG_DIR_ENV = "VK_AGENT_CONFIG_DIR";

/** Current directory name under `~/.config`. */
export const CONFIG_DIR_NAME = "vaultkeepr-agent";

/** Pre-rename directory name, migrated once at startup (see below). */
export const LEGACY_CONFIG_DIR_NAME = "vaultkeeper-agent";

export const BIN_PINS_FILE = "bin-pins.json";

export interface AgentConfigPaths {
  dir: string;
  mandatePath: string;
  keyPath: string;
  logPath: string;
  pinsPath: string;
}

const DIR_MODE = 0o700;
const FILE_MODE = 0o600;

/**
 * One-time migration of the pre-rename directory: when
 * `~/.config/vaultkeeper-agent` exists and `~/.config/vaultkeepr-agent` does not,
 * rename it (never copy) so a live mandate is carried over. A failed rename
 * keeps the legacy directory in use rather than silently losing the mandate.
 * Returns the directory to use. `legacyDir` is injectable for tests.
 */
export function migrateLegacyConfigDir(
  dir: string,
  legacyDir: string = join(dirname(dir), LEGACY_CONFIG_DIR_NAME)
): string {
  if (legacyDir === dir) return dir;
  if (!existsSync(legacyDir) || existsSync(dir)) return dir;
  try {
    renameSync(legacyDir, dir);
    process.stderr.write(
      `vaultkeepr-agent: configuration migrated from ${legacyDir} to ${dir}\n`
    );
    return dir;
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    process.stderr.write(
      `vaultkeepr-agent: migration of ${legacyDir} failed (${reason}); still using ${legacyDir}\n`
    );
    return legacyDir;
  }
}

/**
 * Resolves `~/.config/vaultkeepr-agent` (migrating the legacy directory once).
 * The env override exists so tests can use a throw-away directory; nothing else
 * reads it.
 */
export function agentConfigDir(env: NodeJS.ProcessEnv = process.env): string {
  const override = env[CONFIG_DIR_ENV];
  if (typeof override === "string" && override.trim() !== "") {
    return override;
  }
  return migrateLegacyConfigDir(join(homedir(), ".config", CONFIG_DIR_NAME));
}

export function configPaths(dir: string = agentConfigDir()): AgentConfigPaths {
  return {
    dir,
    mandatePath: join(dir, "mandate.json"),
    keyPath: join(dir, "agent-key.json"),
    logPath: join(dir, "access.log"),
    pinsPath: join(dir, BIN_PINS_FILE)
  };
}

/** Creates the config directory with mode 700 (the agent key lives there). */
export async function ensurePrivateDir(dir: string): Promise<void> {
  await mkdir(dir, { recursive: true, mode: DIR_MODE });
  // mkdir's mode is masked by the umask, so the chmod is the real guarantee.
  await chmod(dir, DIR_MODE);
}

/** Writes a file that must stay owner-only, whatever the umask says. */
export async function writePrivateFile(
  path: string,
  content: string
): Promise<void> {
  await mkdir(dirname(path), { recursive: true, mode: DIR_MODE });
  await writeFile(path, content, { mode: FILE_MODE, encoding: "utf8" });
  await chmod(path, FILE_MODE);
}

export async function readTextFile(path: string): Promise<string> {
  return await readFile(path, "utf8");
}
