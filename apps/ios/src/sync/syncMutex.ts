






































import { logger } from "@vaultkeepr/logger";

let _tail: Promise<unknown> = Promise.resolve();

export interface LockOptions {

  timeoutMs?: number;

  label?: string;
}







export async function withSyncLock<T>(
fn: () => Promise<T>,
opts: LockOptions = {})
: Promise<T | null> {
  const { timeoutMs = 30_000, label = "sync" } = opts;
  const prev = _tail;
  let release!: () => void;
  _tail = new Promise<void>((r) => {
    release = r;
  });


  try {
    await prev;
  } catch {

  }


  let timeoutHandle: ReturnType<typeof setTimeout> | null = null;
  const timeoutPromise = new Promise<"timeout">((resolve) => {
    timeoutHandle = setTimeout(() => resolve("timeout"), timeoutMs);
  });

  const workPromise = (async () => {
    try {
      return await fn();
    } finally {
      release();
      if (timeoutHandle) clearTimeout(timeoutHandle);
    }
  })();

  const result = await Promise.race([workPromise, timeoutPromise]);
  if (result === "timeout") {


    const isDev = typeof __DEV__ !== "undefined" && __DEV__;
    if (isDev) {
      logger.warn(`[syncMutex] ${label} timed out after ${timeoutMs}ms`);
    }
    return null;
  }
  return result as T;
}




export function __resetSyncLockForTests(): void {
  _tail = Promise.resolve();
}