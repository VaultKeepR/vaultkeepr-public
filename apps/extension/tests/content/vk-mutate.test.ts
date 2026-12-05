import { describe, it, expect, beforeEach } from "vitest";
import { setupDOM } from "../helpers/dom-mock";

beforeEach(() => {
  setupDOM();
});

describe("vk-mutate.ts", () => {
  it("vkMutate executes the function and resets flag", async () => {
    const { vkMutate, isVkMutating } = await import("../../content-src/vk-mutate");
    expect(isVkMutating()).toBe(false);
    let executed = false;
    vkMutate(() => {executed = true;});
    expect(executed).toBe(true);



    await new Promise((r) => setTimeout(r, 0));
    expect(isVkMutating()).toBe(false);
  });

  it("vkMutate sets flag during execution", async () => {
    const { vkMutate, isVkMutating } = await import("../../content-src/vk-mutate");
    let flagDuring = false;
    vkMutate(() => {flagDuring = isVkMutating();});
    expect(flagDuring).toBe(true);
  });

  it("vkMutate resets flag even if function throws", async () => {
    const { vkMutate, isVkMutating } = await import("../../content-src/vk-mutate");
    try {
      vkMutate(() => {throw new Error("test");});
    } catch {}

    await new Promise((r) => setTimeout(r, 0));
    expect(isVkMutating()).toBe(false);
  });
});