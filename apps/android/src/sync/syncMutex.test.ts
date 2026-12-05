






import { describe, it, expect, beforeEach } from "vitest";
import {
  withSyncLock,
  __resetSyncLockForTests } from
"./syncMutex";

beforeEach(() => {
  __resetSyncLockForTests();
});

describe("syncMutex — withSyncLock", () => {
  it("serializes two concurrent critical sections", async () => {
    const order: string[] = [];

    const slow = withSyncLock(async () => {
      order.push("slow-start");
      await new Promise((r) => setTimeout(r, 30));
      order.push("slow-end");
      return "slow";
    });

    const fast = withSyncLock(async () => {
      order.push("fast-start");
      order.push("fast-end");
      return "fast";
    });

    const [r1, r2] = await Promise.all([slow, fast]);

    expect(r1).toBe("slow");
    expect(r2).toBe("fast");
    expect(order).toEqual([
    "slow-start",
    "slow-end",
    "fast-start",
    "fast-end"]
    );
  });

  it("does not block next operation if the previous one throws", async () => {
    const failing = withSyncLock(async () => {
      throw new Error("boom");
    });
    const next = withSyncLock(async () => "ok");
    await expect(failing).rejects.toThrow("boom");
    await expect(next).resolves.toBe("ok");
  });

  it("returns null on timeout", async () => {
    const result = await withSyncLock(
      async () => {
        await new Promise((r) => setTimeout(r, 100));
        return "never";
      },
      { timeoutMs: 20 }
    );
    expect(result).toBeNull();
  });
});