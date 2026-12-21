// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  GEN_HISTORY_KEY,
  clearGenHistory,
  pushHistory,
  type GenHistoryItem
} from "../genHistory";

describe("pushHistory", () => {
  it("prepends the generated password with its creation time", () => {
    expect(pushHistory([], "abc", 1000)).toEqual([{ password: "abc", createdAt: 1000 }]);
  });

  it("deduplicates a consecutive identical password", () => {
    const prev: GenHistoryItem[] = [{ password: "abc", createdAt: 1000 }];
    expect(pushHistory(prev, "abc", 2000)).toEqual([{ password: "abc", createdAt: 1000 }]);
  });

  it("keeps a repeat that is not consecutive", () => {
    const prev: GenHistoryItem[] = [
      { password: "abc", createdAt: 1000 },
      { password: "xyz", createdAt: 900 }
    ];
    const items = pushHistory(prev, "xyz", 2000);
    expect(items[0].password).toBe("xyz");
    expect(items[1].password).toBe("abc");
  });

  it("caps at 20 items by default", () => {
    const prev: GenHistoryItem[] = Array.from({ length: 20 }, (_, i) => ({
      password: `p${i}`,
      createdAt: i
    }));
    const items = pushHistory(prev, "new", 1000);
    expect(items).toHaveLength(20);
    expect(items[0].password).toBe("new");
    expect(items[items.length - 1].password).toBe("p18");
  });

  it("honours a custom max", () => {
    const prev: GenHistoryItem[] = [
      { password: "a", createdAt: 1 },
      { password: "b", createdAt: 2 }
    ];
    const items = pushHistory(prev, "c", 3, 2);
    expect(items).toHaveLength(2);
    expect(items.map((i) => i.password)).toEqual(["c", "a"]);
  });

  it("ignores an empty password", () => {
    expect(pushHistory([], "", 1)).toEqual([]);
  });
});

describe("generator history storage", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    window.localStorage.clear();
  });

  it("history is never persisted: no module writes to localStorage", () => {
    pushHistory([], "abc", 1);
    expect(window.localStorage.getItem(GEN_HISTORY_KEY)).toBeNull();
  });

  it("clearGenHistory purges legacy persisted passwords from older versions", () => {
    window.localStorage.setItem(GEN_HISTORY_KEY, JSON.stringify([{ password: "abc", createdAt: 1 }]));
    clearGenHistory();
    expect(window.localStorage.getItem(GEN_HISTORY_KEY)).toBeNull();
  });
});
