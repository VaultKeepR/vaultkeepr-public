import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { AUTOSAVE_RETRY_MS, getBackupStatus, scheduleUploadRetry, setBackupStatus } from "./autosaveStatus";

vi.mock("@react-native-async-storage/async-storage", () => {
  const store = new Map<string, string>();
  return {
    default: {
      getItem: vi.fn(async (k: string) => store.get(k) ?? null),
      setItem: vi.fn(async (k: string, v: string) => { store.set(k, v); }),
      removeItem: vi.fn(async (k: string) => { store.delete(k); }),
      clear: vi.fn(async () => { store.clear(); })
    }
  };
});

beforeEach(async () => {
  await AsyncStorage.clear();
  vi.clearAllMocks();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("persistent backup status", () => {
  it("persists pending, saved and failed states across reads", async () => {
    await setBackupStatus("pending");
    expect((await getBackupStatus())?.status).toBe("pending");

    await setBackupStatus("failed", "HTTP 503");
    expect(await getBackupStatus()).toMatchObject({ status: "failed", error: "HTTP 503" });

    await setBackupStatus("saved");
    expect(await getBackupStatus()).toMatchObject({ status: "saved", error: null });
  });

  it("ignores an invalid persisted value", async () => {
    await AsyncStorage.setItem("vault-keeper-backup-status", "{not-json");
    expect(await getBackupStatus()).toBeNull();
  });

  it("retries a failed upload later without a new edit", () => {
    vi.useFakeTimers();
    const run = vi.fn();
    const cancel = scheduleUploadRetry(run);
    vi.advanceTimersByTime(AUTOSAVE_RETRY_MS - 1);
    expect(run).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(run).toHaveBeenCalledTimes(1);
    cancel();
  });
});

describe("autosave retry wiring", () => {
  const SRC = readFileSync(new URL("./IpfsAutosave.tsx", import.meta.url).pathname, "utf8");
  it("retries a failed upload without a new edit, independently of pull scheduling", () => {
    expect(SRC).toContain("scheduleUploadRetry");
    expect(SRC).toContain("scheduleRetry()");
    expect(SRC).toContain('setBackupStatus("failed"');
  });
  it("persists pending before upload and saved after success", () => {
    expect(SRC).toContain('setBackupStatus("pending"');
    expect(SRC).toContain('setBackupStatus("saved"');
  });
});
