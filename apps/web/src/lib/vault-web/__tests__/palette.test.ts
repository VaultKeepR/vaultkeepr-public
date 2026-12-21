import { describe, expect, it } from "vitest";
import type { FolderNode, VaultEntry } from "@vaultkeepr/core";
import {
  buildCommands,
  filterCommands,
  fuzzyScore
} from "../../../app/vault/screens/paletteHelpers";

function entry(partial: Partial<VaultEntry> = {}): VaultEntry {
  return { id: "entry-1", url: "", username: "user", password: "", ...partial };
}

function folder(id: string, name: string): FolderNode {
  return { id, name, parentId: null, sortOrder: 0, createdAt: 0 };
}

describe("fuzzyScore", () => {
  it("scores an exact match highest", () => {
    const exact = fuzzyScore("github", "GitHub");
    expect(exact).toBeGreaterThan(0);
    expect(exact).toBeGreaterThanOrEqual(fuzzyScore("git", "GitHub"));
  });

  it("is case-insensitive", () => {
    expect(fuzzyScore("GIT", "github")).toBeGreaterThan(0);
    expect(fuzzyScore("Hub", "GITHUB")).toBeGreaterThan(0);
  });

  it("folds ASCII accents deterministically", () => {
    expect(fuzzyScore("cafe", "Café")).toBeGreaterThan(0);
    expect(fuzzyScore("creme", "Crème")).toBe(fuzzyScore("creme", "CrEMe"));
  });

  it("returns -1 on non-match", () => {
    expect(fuzzyScore("xyz", "GitHub")).toBe(-1);
    expect(fuzzyScore("git!", "GitHub")).toBe(-1);
  });

  it("returns 0 for an empty query", () => {
    expect(fuzzyScore("", "GitHub")).toBe(0);
  });

  it("ranks a contiguous subsequence above a disjoint one", () => {
    const contiguous = fuzzyScore("git", "GitHub");
    const disjoint = fuzzyScore("gt", "GitHub");
    expect(contiguous).toBeGreaterThan(disjoint);
    expect(disjoint).toBeGreaterThan(0);
  });

  it("rewards matches at the start of a word", () => {
    const wordStart = fuzzyScore("hub", "Git Hub");
    const midWord = fuzzyScore("hub", "GitxHubx");
    expect(wordStart).toBeGreaterThan(midWord);
  });

  it("prefers earlier matches within the same run shape", () => {
    expect(fuzzyScore("ada", "ada lovelace")).toBeGreaterThan(fuzzyScore("ada", "charles ada"));
  });
});

describe("buildCommands", () => {
  const actions = [
    { id: "action-lock", label: "Lock vault", run: () => undefined }
  ];

  it("labels entries with title or username and preserves input order", () => {
    const commands = buildCommands({
      entries: [
        entry({ id: "e1", title: "GitHub", username: "ada" }),
        entry({ id: "e2", username: "bob" })
      ],
      folders: [],
      actions: [],
      onSelectEntry: () => undefined,
      onSelectFolder: () => undefined
    });
    expect(commands.map((c) => [c.id, c.group, c.label])).toEqual([
      ["entry-e1", "entries", "GitHub"],
      ["entry-e2", "entries", "bob"]
    ]);
    expect(commands[0].hint).toBe("ada");
    expect(commands[1].hint).toBeUndefined();
  });

  it("wraps folders with their name in the folders group", () => {
    const commands = buildCommands({
      entries: [],
      folders: [folder("f1", "Work")],
      actions: [],
      onSelectEntry: () => undefined,
      onSelectFolder: () => undefined
    });
    expect(commands).toEqual([
      { id: "folder-f1", group: "folders", label: "Work", hint: undefined, run: expect.any(Function) }
    ]);
  });

  it("keeps action ids, labels and run callbacks in the actions group", () => {
    const run = () => undefined;
    const commands = buildCommands({
      entries: [],
      folders: [],
      actions,
      onSelectEntry: () => undefined,
      onSelectFolder: () => undefined
    });
    expect(commands).toHaveLength(1);
    expect(commands[0]).toMatchObject({ id: "action-lock", group: "actions", label: "Lock vault" });
    expect(commands[0].run).toBe(actions[0].run);
  });

  it("wires entry selection to onSelectEntry with the entry id", () => {
    let picked: string | null = null;
    const commands = buildCommands({
      entries: [entry({ id: "e9" })],
      folders: [],
      actions: [],
      onSelectEntry: (id) => {
        picked = id;
      },
      onSelectFolder: () => undefined
    });
    commands[0].run();
    expect(picked).toBe("e9");
  });

  it("orders groups entries, folders, actions", () => {
    const commands = buildCommands({
      entries: [entry({ id: "e1" })],
      folders: [folder("f1", "Work")],
      actions,
      onSelectEntry: () => undefined,
      onSelectFolder: () => undefined
    });
    expect(commands.map((c) => c.group)).toEqual(["entries", "folders", "actions"]);
  });
});

describe("filterCommands", () => {
  const actions = [
    { id: "action-lock", label: "Lock vault", run: () => undefined },
    { id: "action-cloud", label: "Open cloud", run: () => undefined }
  ];

  function seed() {
    return buildCommands({
      entries: [
        entry({ id: "e1", title: "GitHub", username: "ada" }),
        entry({ id: "e2", username: "gitlab" }),
        entry({ id: "e3", title: "Bank", username: "bob" })
      ],
      folders: [folder("f1", "Work")],
      actions,
      onSelectEntry: () => undefined,
      onSelectFolder: () => undefined
    });
  }

  it("returns the first twelve commands in group order for an empty query", () => {
    const filtered = filterCommands(seed());
    expect(filtered.map((c) => c.id)).toEqual(["entry-e1", "entry-e2", "entry-e3", "folder-f1", "action-lock", "action-cloud"]);
  });

  it("filters non-matching commands and sorts by descending score", () => {
    const filtered = filterCommands(seed(), "git");
    expect(filtered.map((c) => c.id)).toEqual(["entry-e1", "entry-e2"]);
  });

  it("matches action labels and ranks an exact action above a partial entry", () => {
    const filtered = filterCommands(seed(), "lock");
    expect(filtered.map((c) => c.id)).toEqual(["action-lock"]);
    const cloud = filterCommands(seed(), "cloud");
    expect(cloud.map((c) => c.id)).toEqual(["action-cloud"]);
  });

  it("ranks a word-start match above a mid-word match", () => {
    const commands = buildCommands({
      entries: [entry({ id: "mid", title: "GitxHubx" }), entry({ id: "start", title: "Git Hub" })],
      folders: [],
      actions: [],
      onSelectEntry: () => undefined,
      onSelectFolder: () => undefined
    });
    const filtered = filterCommands(commands, "hub");
    expect(filtered.map((c) => c.id)).toEqual(["entry-start", "entry-mid"]);
  });

  it("respects the limit", () => {
    const many = Array.from({ length: 20 }, (_, i) => entry({ id: `e${i}`, username: `user${i}` }));
    const commands = buildCommands({
      entries: many,
      folders: [],
      actions: [],
      onSelectEntry: () => undefined,
      onSelectFolder: () => undefined
    });
    expect(filterCommands(commands, "e", 12)).toHaveLength(12);
  });

  it("returns an empty list when nothing matches", () => {
    expect(filterCommands(seed(), "zzz")).toEqual([]);
  });
});
