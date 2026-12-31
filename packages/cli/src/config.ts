import { existsSync, renameSync } from "node:fs";
import { chmod, mkdir, open, readFile, rename, rm, writeFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import { basename, dirname, join } from "node:path";
import { homedir } from "node:os";

/** Directory holding the paired identity, the local vault and the sync state. */
export const CONFIG_DIR_ENV = "VK_CONFIG_DIR";

/** Current directory name under `~/.config`. */
export const CONFIG_DIR_NAME = "vaultkeepr";

/** Pre-rename directory name, migrated once at startup (see below). */
export const LEGACY_CONFIG_DIR_NAME = "vaultkeeper";

export interface VaultkeeprPaths {
  dir: string;
  identityPath: string;
  vaultPath: string;
  syncStatePath: string;
}

const DIR_MODE = 0o700;
const FILE_MODE = 0o600;

/**
 * One-time migration of the pre-rename directory: when `~/.config/vaultkeeper`
 * exists and `~/.config/vaultkeepr` does not, rename it (never copy). A live
 * pairing must survive the rename; a failed rename keeps the legacy directory
 * in use rather than silently starting from an empty one. Returns the
 * directory to use. `legacyDir` is injectable for tests.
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
      `vaultkeepr: configuration migrated from ${legacyDir} to ${dir}\n`
    );
    return dir;
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    process.stderr.write(
      `vaultkeepr: migration of ${legacyDir} failed (${reason}); still using ${legacyDir}\n`
    );
    return legacyDir;
  }
}

/**
 * Resolves `~/.config/vaultkeepr` (migrating the legacy directory once). The
 * env override exists so tests (and a throw-away profile) never touch the real
 * vault directory.
 */
export function vaultkeeprConfigDir(env: NodeJS.ProcessEnv = process.env): string {
  const override = env[CONFIG_DIR_ENV];
  if (typeof override === "string" && override.trim() !== "") {
    return override;
  }
  return migrateLegacyConfigDir(join(homedir(), ".config", CONFIG_DIR_NAME));
}

export function configPaths(dir: string = vaultkeeprConfigDir()): VaultkeeprPaths {
  return {
    dir,
    identityPath: join(dir, "identity.json"),
    vaultPath: join(dir, "vault.json"),
    syncStatePath: join(dir, "sync-state.json")
  };
}

/** Creates the config directory with mode 700. */
export async function ensurePrivateDir(dir: string): Promise<void> {
  await mkdir(dir, { recursive: true, mode: DIR_MODE });
  // mkdir's mode is masked by the umask, so the chmod is the real guarantee.
  await chmod(dir, DIR_MODE);
}

/** Writes a file that must stay owner-only, whatever the umask says. */
export async function writePrivateFile(path: string, content: string): Promise<void> {
  await mkdir(dirname(path), { recursive: true, mode: DIR_MODE });
  await writeFile(path, content, { mode: FILE_MODE, encoding: "utf8" });
  await chmod(path, FILE_MODE);
}

/**
 * Atomically replaces a private file: write a sibling temp file (mode 600),
 * fsync it, then rename over the target. A crash or failed write leaves the
 * previous file intact instead of a truncated one. The temp file only ever
 * holds the caller's content, so identity metadata never contains clear
 * secrets while this runs.
 */
export async function writePrivateFileAtomic(path: string, content: string): Promise<void> {
  const dir = dirname(path);
  const temp = join(
    dir,
    `.${basename(path)}.${process.pid}.${randomBytes(8).toString("hex")}.tmp`
  );
  await mkdir(dir, { recursive: true, mode: DIR_MODE });
  let handle;
  try {
    handle = await open(temp, "wx", FILE_MODE);
    await handle.writeFile(content, { encoding: "utf8" });
    await handle.sync();
    await handle.close();
    handle = undefined;
    await chmod(temp, FILE_MODE);
    await rename(temp, path);
  } catch (error) {
    if (handle !== undefined) {
      await handle.close().catch(() => {});
    }
    await rm(temp, { force: true }).catch(() => {});
    throw error;
  }
}

export async function readTextFile(path: string): Promise<string> {
  return await readFile(path, "utf8");
}

/** Reads a file, answering null when it does not exist (first run). */
export async function readTextFileOrNull(path: string): Promise<string | null> {
  try {
    return await readTextFile(path);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT") return null;
    throw error;
  }
}
