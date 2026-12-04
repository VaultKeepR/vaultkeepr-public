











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

  it("serializes many concurrent critical sections in submission order", async () => {
    const order: number[] = [];

    const tasks = Array.from({ length: 5 }, (_, i) =>
    withSyncLock(async () => {
      order.push(i);
      await new Promise((r) => setTimeout(r, 5));
      return i;
    })
    );

    const results = await Promise.all(tasks);



    expect(results).toEqual([0, 1, 2, 3, 4]);
    expect(order).toEqual([0, 1, 2, 3, 4]);
  });

  it("does not block next operation if the previous one throws", async () => {
    const order: string[] = [];

    const failing = withSyncLock(async () => {
      order.push("fail-start");
      throw new Error("boom");
    });

    const next = withSyncLock(async () => {
      order.push("next-start");
      return "ok";
    });

    await expect(failing).rejects.toThrow("boom");
    await expect(next).resolves.toBe("ok");
    expect(order).toEqual(["fail-start", "next-start"]);
  });

  it("returns null on timeout", async () => {
    const result = await withSyncLock(
      async () => {
        await new Promise((r) => setTimeout(r, 100));
        return "never";
      },
      { timeoutMs: 20, label: "test-timeout" }
    );

    expect(result).toBeNull();
  });

  it("propagates the value returned by the critical section", async () => {
    const result = await withSyncLock(async () => {
      return { ok: true, value: 42 };
    });
    expect(result).toEqual({ ok: true, value: 42 });
  });

  it("chains the next operation even if the previous was still pending", async () => {



    const order: string[] = [];

    const first = withSyncLock(async () => {
      order.push("first-body");
      await new Promise((r) => setTimeout(r, 10));
      order.push("first-end");
    });


    const secondPromise = withSyncLock(async () => {
      order.push("second-body");
    });

    await first;
    await secondPromise;


    expect(order.indexOf("first-end")).toBeLessThan(
      order.indexOf("second-body")
    );
  });
});