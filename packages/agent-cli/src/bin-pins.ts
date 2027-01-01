import { createHash } from "node:crypto";
import { closeSync, fstatSync, openSync, readSync } from "node:fs";
import { isAbsolute } from "node:path";
import { resolveBinPath } from "./allowlist";
import {
  configPaths,
  ensurePrivateDir,
  readTextFile,
  writePrivateFile
} from "./config";

/**
 * Binary identity pins for `vaultkeepr-agent run`.
 *
 * The mandate allowlist matches a command by resolved path (PATH lookup then
 * realpath). That is not enough on its own: a binary substituted at the same
 * path, or installed earlier on PATH under the same name, would inherit the
 * entry values. A pin records the owner-approved SHA-256 of the resolved
 * binary; `run` refuses anything unpinned or whose bytes changed.
 */
export interface BinaryPin {
  /** Lower-case hex SHA-256 of the executable file content. */
  sha256: string;
}

export interface BinaryPinStore {
  version: 1;
  /** Keyed by the canonical (realpath) binary path. */
  pins: Record<string, BinaryPin>;
}

export const BIN_PINS_VERSION = 1 as const;

const SHA256_HEX = /^[0-9a-f]{64}$/;

export function emptyBinPinStore(): BinaryPinStore {
  return { version: BIN_PINS_VERSION, pins: {} };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Parses the pin store. A malformed store is refused instead of being treated
 * as empty: silently ignoring a corrupted pin file could hide tampering.
 */
export function parseBinPinStore(raw: string): BinaryPinStore {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new Error("binary pin store is not valid JSON");
  }
  if (
    !isRecord(data) ||
    data.version !== BIN_PINS_VERSION ||
    !isRecord(data.pins)
  ) {
    throw new Error("binary pin store has an invalid format");
  }
  const pins: Record<string, BinaryPin> = {};
  for (const [path, value] of Object.entries(data.pins)) {
    if (
      !isAbsolute(path) ||
      !isRecord(value) ||
      typeof value.sha256 !== "string" ||
      !SHA256_HEX.test(value.sha256)
    ) {
      throw new Error("binary pin store has an invalid format");
    }
    pins[path] = { sha256: value.sha256 };
  }
  return { version: BIN_PINS_VERSION, pins };
}

/** Loads the pin store; a missing file is an empty store (nothing pinned). */
export async function loadBinPinStore(pinsPath: string): Promise<BinaryPinStore> {
  let raw: string;
  try {
    raw = await readTextFile(pinsPath);
  } catch (error) {
    if ((error as NodeJS.ErrnoException)?.code === "ENOENT") {
      return emptyBinPinStore();
    }
    throw error;
  }
  return parseBinPinStore(raw);
}

export async function saveBinPinStore(
  pinsPath: string,
  store: BinaryPinStore
): Promise<void> {
  await writePrivateFile(pinsPath, `${JSON.stringify(store, null, 2)}\n`);
}

/**
 * Streams the file through SHA-256. Opening a descriptor once and requiring a
 * regular file avoids hashing a FIFO/device path and keeps memory bounded.
 */
export function hashBinaryFile(path: string): string {
  const fd = openSync(path, "r");
  try {
    const stats = fstatSync(fd);
    if (!stats.isFile()) {
      throw new Error(`not a regular file: ${path}`);
    }
    const hash = createHash("sha256");
    const buffer = Buffer.allocUnsafe(64 * 1024);
    let read: number;
    while ((read = readSync(fd, buffer, 0, buffer.length, null)) > 0) {
      hash.update(buffer.subarray(0, read));
    }
    return hash.digest("hex");
  } finally {
    closeSync(fd);
  }
}

export interface BinaryPinResult {
  path: string;
  sha256: string;
  /** True when this call changed the stored pin. */
  updated: boolean;
  previousSha256?: string;
}

/**
 * Records the identity of the binary `bin` resolves to under `pathEnv`.
 * Explicit owner action: only `vaultkeepr-agent pin` calls this.
 */
export async function pinBinary(options: {
  configDir: string;
  bin: string;
  pathEnv: string;
}): Promise<BinaryPinResult> {
  const resolved = resolveBinPath(options.bin, options.pathEnv);
  if (resolved === null) {
    throw new Error(`binary not found: ${options.bin}`);
  }
  const paths = configPaths(options.configDir);
  await ensurePrivateDir(paths.dir);
  const store = await loadBinPinStore(paths.pinsPath);
  const sha256 = hashBinaryFile(resolved);
  const previous = store.pins[resolved]?.sha256;
  if (previous !== sha256) {
    store.pins[resolved] = { sha256 };
    await saveBinPinStore(paths.pinsPath, store);
  }
  return {
    path: resolved,
    sha256,
    updated: previous !== sha256,
    ...(previous === undefined ? {} : { previousSha256: previous })
  };
}

/**
 * Refuses an unpinned binary or one whose current bytes differ from the pin.
 * Returns the verified digest. Errors only name the binary and its digests,
 * never entry values.
 */
export function verifyBinaryPin(
  resolvedPath: string,
  store: BinaryPinStore
): string {
  const pin = store.pins[resolvedPath];
  if (pin === undefined) {
    throw new Error(
      `binary identity is not pinned: ${resolvedPath}. Review it, then run "vaultkeepr-agent pin ${resolvedPath}" to record its SHA-256 fingerprint.`
    );
  }
  const actual = hashBinaryFile(resolvedPath);
  if (actual !== pin.sha256) {
    throw new Error(
      `binary identity mismatch for ${resolvedPath}: pinned sha256 ${pin.sha256}, found ${actual}. Examine the binary, then run "vaultkeepr-agent pin ${resolvedPath}" if the change is legitimate.`
    );
  }
  return actual;
}
