import {describe, it, expect} from "vitest";
import {createSerialQueue} from "./serialQueue";

function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((res) => { resolve = res; });
  return {promise, resolve};
}

const flush = () => new Promise((r) => setTimeout(r, 0));

describe("createSerialQueue", () => {
  it("starts the second task only after the first has resolved", async () => {
    const run = createSerialQueue();
    const first = deferred<string>();
    const events: string[] = [];
    const a = run(async () => { events.push("a:start"); const v = await first.promise; events.push("a:end"); return v; });
    const b = run(async () => { events.push("b:start"); return "B"; });
    await flush();
    expect(events).toEqual(["a:start"]);
    first.resolve("A");
    expect(await a).toBe("A");
    expect(await b).toBe("B");
    expect(events).toEqual(["a:start", "a:end", "b:start"]);
  });

  it("keeps running the next task after a failed one", async () => {
    const run = createSerialQueue();
    const a = run(async () => { throw new Error("boom"); });
    const b = run(async () => "B");
    await expect(a).rejects.toThrow("boom");
    expect(await b).toBe("B");
  });
});
