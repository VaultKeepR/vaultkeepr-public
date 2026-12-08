import { afterEach, describe, expect, it } from "vitest";

import { isDevSyncPaused, setDevSyncPaused } from "./devSyncPause";

const globals = globalThis as any;

afterEach(() => {
  globals.__DEV__ = true;
  setDevSyncPaused(false);
});

describe("devSyncPause", () => {
  it("is not paused by default", () => {
    expect(isDevSyncPaused()).toBe(false);
  });

  it("pauses and resumes in a development build", () => {
    expect(setDevSyncPaused(true)).toBe(true);
    expect(isDevSyncPaused()).toBe(true);
    expect(setDevSyncPaused(false)).toBe(false);
    expect(isDevSyncPaused()).toBe(false);
  });

  it("never pauses a build that is not a development one", () => {
    globals.__DEV__ = false;
    expect(setDevSyncPaused(true)).toBe(false);
    expect(isDevSyncPaused()).toBe(false);
    globals.__DEV__ = undefined;
    expect(setDevSyncPaused(true)).toBe(false);
    expect(isDevSyncPaused()).toBe(false);
  });
});
