import { describe, expect, it } from "vitest";
import {
  FAVORITES_GROUP_ID,
  groupEntries,
  listTotpsDirty,
  sortEntries,
  type ListSortMode,
  type TOTPDisplay
} from "../../../app/vault/screens/useTOTPList";
import { ENTRY_GROUP_IDS, type VaultEntry } from "@vaultkeepr/core";

function entry(partial: Partial<VaultEntry> & { id: string }): VaultEntry {
  return { url: "", username: "user", password: "secret", ...partial };
}

function totp(code: string, remaining: number): TOTPDisplay {
  return { code, remaining };
}

describe("groupEntries", () => {
  it("returns an empty section list for an empty vault", () => {
    expect(groupEntries([])).toEqual([]);
  });

  it("puts favorites first in a favoris section", () => {
    const sections = groupEntries([
      entry({ id: "a", title: "Plain" }),
      entry({ id: "b", title: "Starred", favorite: true })
    ]);
    expect(sections[0]!.groupId).toBe(FAVORITES_GROUP_ID);
    expect(sections[0]!.entries.map((e) => e.id)).toEqual(["b"]);
  });

  it("omits the favoris section when no entry is favorite", () => {
    const sections = groupEntries([entry({ id: "a" })]);
    expect(sections.some((s) => s.groupId === FAVORITES_GROUP_ID)).toBe(false);
  });

  it("orders builtin groups in ENTRY_GROUP_IDS order", () => {
    const sections = groupEntries([
      entry({ id: "seed", customGroup: "seeds" }),
      entry({ id: "note", customGroup: "notes" }),
      entry({ id: "card", customGroup: "cartes" }),
      entry({ id: "ident", customGroup: "identifiants" }),
      entry({ id: "identity", customGroup: "identites" }),
      entry({ id: "api", customGroup: "api" })
    ]);
    expect(sections.map((s) => s.groupId)).toEqual([...ENTRY_GROUP_IDS]);
  });

  it("defaults missing customGroup to identifiants", () => {
    const sections = groupEntries([entry({ id: "a" }), entry({ id: "b", customGroup: undefined })]);
    expect(sections).toHaveLength(1);
    expect(sections[0]!.groupId).toBe("identifiants");
    expect(sections[0]!.entries.map((e) => e.id)).toEqual(["a", "b"]);
  });

  it("defaults unknown customGroup to identifiants", () => {
    const sections = groupEntries([entry({ id: "a", customGroup: "does-not-exist" })]);
    expect(sections.map((s) => s.groupId)).toEqual(["identifiants"]);
  });

  it("groups extension-written entries by the folder convention", () => {
    const sections = groupEntries([
      entry({ id: "i", folder: "identites" }),
      entry({ id: "c", folder: "cartes" }),
      entry({ id: "n", folder: "notes" }),
      entry({ id: "s", folder: "seeds" })
    ]);
    const byGroup = new Map(sections.map((s) => [s.groupId, s.entries.map((e) => e.id)]));
    expect(byGroup.get("identites")).toEqual(["i"]);
    expect(byGroup.get("cartes")).toEqual(["c"]);
    expect(byGroup.get("notes")).toEqual(["n"]);
    expect(byGroup.get("seeds")).toEqual(["s"]);
  });

  it("folds accents and case when resolving the group from folder", () => {
    const sections = groupEntries([entry({ id: "i", folder: "Identités" })]);
    expect(sections.map((s) => s.groupId)).toEqual(["identites"]);
  });

  it("gives customGroup precedence over folder", () => {
    const sections = groupEntries([entry({ id: "a", customGroup: "notes", folder: "cartes" })]);
    expect(sections.map((s) => s.groupId)).toEqual(["notes"]);
  });

  it("falls back to identifiants for an unknown folder", () => {
    const sections = groupEntries([entry({ id: "a", folder: "pro" })]);
    expect(sections.map((s) => s.groupId)).toEqual(["identifiants"]);
  });

  it("keeps relative order within a group", () => {
    const sections = groupEntries([
      entry({ id: "n2", customGroup: "notes" }),
      entry({ id: "c1", customGroup: "cartes" }),
      entry({ id: "n1", customGroup: "notes" })
    ]);
    const notes = sections.find((s) => s.groupId === "notes");
    expect(notes!.entries.map((e) => e.id)).toEqual(["n2", "n1"]);
  });

  it("lists favorite entries only once (excluded from their builtin group)", () => {
    const sections = groupEntries([
      entry({ id: "fav-card", customGroup: "cartes", favorite: true }),
      entry({ id: "plain-card", customGroup: "cartes" })
    ]);
    expect(sections).toHaveLength(2);
    expect(sections[0]!.groupId).toBe(FAVORITES_GROUP_ID);
    expect(sections[0]!.entries.map((e) => e.id)).toEqual(["fav-card"]);
    const cards = sections.find((s) => s.groupId === "cartes");
    expect(cards!.entries.map((e) => e.id)).toEqual(["plain-card"]);
  });
});

describe("listTotpsDirty", () => {
  it("returns false for equal maps", () => {
    const a = new Map<string, TOTPDisplay>([["e1", totp("123456", 30)]]);
    const b = new Map<string, TOTPDisplay>([["e1", totp("123456", 30)]]);
    expect(listTotpsDirty(a, b)).toBe(false);
  });

  it("returns true when a code changes", () => {
    const a = new Map<string, TOTPDisplay>([["e1", totp("123456", 1)]]);
    const b = new Map<string, TOTPDisplay>([["e1", totp("654321", 30)]]);
    expect(listTotpsDirty(a, b)).toBe(true);
  });

  it("returns true when only remaining changes", () => {
    const a = new Map<string, TOTPDisplay>([["e1", totp("123456", 12)]]);
    const b = new Map<string, TOTPDisplay>([["e1", totp("123456", 11)]]);
    expect(listTotpsDirty(a, b)).toBe(true);
  });

  it("returns true when an entry gains or loses a totp", () => {
    const a = new Map<string, TOTPDisplay>();
    const b = new Map<string, TOTPDisplay>([["e1", totp("123456", 30)]]);
    expect(listTotpsDirty(a, b)).toBe(true);
    expect(listTotpsDirty(b, a)).toBe(true);
  });
});

describe("sortEntries", () => {
  const base = { url: "", username: "user", password: "secret" } as const;

  it("recent sorts by modifiedAt descending, missing modifiedAt counts as oldest", () => {
    const entries: VaultEntry[] = [
      { ...base, id: "old", title: "Old", modifiedAt: 100 },
      { ...base, id: "new", title: "New", modifiedAt: 300 },
      { ...base, id: "never", title: "Never" },
      { ...base, id: "mid", title: "Mid", modifiedAt: 200 }
    ];
    expect(sortEntries(entries, "recent").map((e) => e.id)).toEqual(["new", "mid", "old", "never"]);
  });

  it("az and za sort by title case-insensitively", () => {
    const entries: VaultEntry[] = [
      { ...base, id: "b", title: "banana" },
      { ...base, id: "a", title: "Apple" },
      { ...base, id: "c", title: "cherry" }
    ];
    expect(sortEntries(entries, "az").map((e) => e.id)).toEqual(["a", "b", "c"]);
    expect(sortEntries(entries, "za").map((e) => e.id)).toEqual(["c", "b", "a"]);
  });

  it("does not mutate the input array", () => {
    const entries: VaultEntry[] = [
      { ...base, id: "b", title: "B" },
      { ...base, id: "a", title: "A" }
    ];
    sortEntries(entries, "az");
    expect(entries.map((e) => e.id)).toEqual(["b", "a"]);
  });

  it("accepts every declared sort mode", () => {
    const modes: ListSortMode[] = ["recent", "az", "za"];
    for (const mode of modes) {
      expect(Array.isArray(sortEntries([], mode))).toBe(true);
    }
  });
});
