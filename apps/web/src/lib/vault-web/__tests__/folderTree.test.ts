import { describe, expect, it } from "vitest";
import {
  createFolder,
  deleteUserFolder,
  moveFolder,
  renameFolder,
  type FolderNode,
  type Vault,
  type VaultEntry
} from "@vaultkeepr/core";
import { buildTree } from "../../../app/vault/screens/FolderTree";
import { FOLDER_NONE, entryFromForm } from "../../../app/vault/screens/formHelpers";

function entry(partial: Partial<VaultEntry> = {}): VaultEntry {
  return { id: "entry-1", url: "", username: "user", password: "", ...partial };
}

function folder(id: string, overrides: Partial<FolderNode> = {}): FolderNode {
  return { id, name: id, parentId: null, sortOrder: 0, createdAt: 0, ...overrides };
}

function vault(partial: Partial<Vault> = {}): Vault {
  return {
    version: 1,
    createdAt: new Date(0).toISOString(),
    entries: [],
    folders: [],
    ...partial
  };
}

describe("buildTree", () => {
  it("lists builtin folders first in sortOrder at depth zero", () => {
    const tree = buildTree(undefined, []);
    expect(tree.map((row) => row.node.id)).toEqual([
      "builtin-identifiants",
      "builtin-cartes",
      "builtin-notes",
      "builtin-identites",
      "builtin-seeds",
      "builtin-api",
      "builtin-passkeys"
    ]);
    expect(tree.every((row) => row.depth === 0 && row.count === 0)).toBe(true);
  });

  it("nests user folders by parentId below the builtins in sortOrder", () => {
    const nodes = [
      folder("folder-pro", { name: "Pro", sortOrder: 1 }),
      folder("folder-work", { name: "Work", sortOrder: 0 }),
      folder("folder-team", { name: "Team", parentId: "folder-work", sortOrder: 0 }),
      folder("folder-deep", { name: "Deep", parentId: "folder-team", sortOrder: 0 })
    ];
    const tree = buildTree(nodes, []);
    expect(tree.map((row) => [row.node.id, row.depth])).toEqual([
      ["builtin-identifiants", 0],
      ["builtin-cartes", 0],
      ["builtin-notes", 0],
      ["builtin-identites", 0],
      ["builtin-seeds", 0],
      ["builtin-api", 0],
      ["builtin-passkeys", 0],
      ["folder-work", 0],
      ["folder-team", 1],
      ["folder-deep", 2],
      ["folder-pro", 0]
    ]);
  });

  it("excludes tombstoned folders and reparents their children to the root", () => {
    const nodes = [
      folder("folder-work", { name: "Work" }),
      folder("folder-team", { name: "Team", parentId: "folder-work", sortOrder: 1 })
    ];
    const tree = buildTree(nodes, [], { "folder-work": 123 });
    expect(tree.map((row) => row.node.id)).not.toContain("folder-work");
    expect(tree.find((row) => row.node.id === "folder-team")?.depth).toBe(0);
  });

  it("treats folders with unknown parents as roots", () => {
    const tree = buildTree([folder("folder-orphan", { parentId: "folder-ghost" })], []);
    expect(tree.find((row) => row.node.id === "folder-orphan")?.depth).toBe(0);
  });

  it("counts entries per folder including builtin group-id aliases", () => {
    const nodes = [folder("folder-work", { name: "Work" })];
    const entries = [
      entry({ id: "a", folder: "identifiants" }),
      entry({ id: "b", folder: "identifiants" }),
      entry({ id: "c", folder: "notes" }),
      entry({ id: "d", folder: "folder-work" }),
      entry({ id: "e" })
    ];
    const counts = new Map(buildTree(nodes, entries).map((row) => [row.node.id, row.count]));
    expect(counts.get("builtin-identifiants")).toBe(2);
    expect(counts.get("builtin-notes")).toBe(1);
    expect(counts.get("folder-work")).toBe(1);
    expect(counts.get("builtin-cartes")).toBe(0);
    expect(counts.get("builtin-seeds")).toBe(0);
  });

  it("renders each builtin folder once even if nodes repeat a builtin id", () => {
    const tree = buildTree([folder("builtin-notes", { name: "Duplicate", sortOrder: 9 })], []);
    expect(tree.filter((row) => row.node.id === "builtin-notes")).toHaveLength(1);
  });
});

describe("core folder semantics", () => {
  it("createFolder appends a user node and the legacy name list", () => {
    const next = createFolder(vault(), "Work");
    expect(next.folderTree).toHaveLength(1);
    expect(next.folderTree?.[0]).toMatchObject({ name: "Work", parentId: null, sortOrder: 0 });
    expect(next.folders).toEqual(["Work"]);
  });

  it("renameFolder updates the node and the legacy name list", () => {
    const created = createFolder(vault(), "Work");
    const folderId = created.folderTree![0].id;
    const next = renameFolder(created, folderId, "Pro");
    expect(next.folderTree?.find((n) => n.id === folderId)?.name).toBe("Pro");
    expect(next.folders).toEqual(["Pro"]);
  });

  it("moveFolder re-parents a folder without touching entries", () => {
    let next = createFolder(vault(), "Work");
    const workId = next.folderTree![0].id;
    next = createFolder(next, "Team");
    const teamId = next.folderTree![1].id;
    const moved = moveFolder(next, teamId, workId);
    expect(moved.folderTree?.find((n) => n.id === teamId)?.parentId).toBe(workId);
    expect(moved.entries).toEqual(next.entries);
  });

  it("deleteUserFolder removes the node, keeps contained entries untouched and tombstones the folder", () => {
    const created = createFolder(vault(), "Work");
    const folderId = created.folderTree![0].id;
    const withEntry: Vault = { ...created, entries: [entry({ id: "e1", folder: folderId })] };
    const next = deleteUserFolder(withEntry, folderId);
    expect(next.folderTree).toHaveLength(0);
    expect(next.folders).toEqual([]);
    expect(typeof next.folderTombstones?.[folderId]).toBe("number");
    expect(next.entries).toEqual(withEntry.entries);
    expect(next.entryTombstones).toBeUndefined();
  });
});

describe("entryFromForm folder handling", () => {
  it("preserves a user folder when editing in the identifiants branch", () => {
    const payload = entryFromForm("identifiants", { username: "ada", password: "x" }, entry({ folder: "folder-work" }));
    expect(payload.folder).toBe("folder-work");
  });

  it("preserves user folders across every structured branch", () => {
    const cases: Array<[string, Record<string, string>]> = [
      ["identites", { firstName: "Jane", lastName: "Doe" }],
      ["cartes", { number: "4242424242424242" }],
      ["seeds", { title: "Phantom", seed: "word one two three" }],
      ["notes", { title: "Liste", notes: "contenu" }]
    ];
    for (const [groupId, values] of cases) {
      const payload = entryFromForm(groupId, values, entry({ folder: "folder-work" }));
      expect(payload.folder).toBe("folder-work");
    }
  });

  it("rewrites builtin folders to the group convention", () => {
    expect(entryFromForm("identifiants", { username: "ada", password: "x" }, entry({ folder: "identifiants" })).folder).toBe("identifiants");
    expect(entryFromForm("identifiants", { username: "ada", password: "x" }, entry({ folder: "builtin-notes" })).folder).toBe("identifiants");
  });

  it("lets the folder select win over the initial folder", () => {
    const payload = entryFromForm(
      "identifiants",
      { username: "ada", password: "x", folder: "folder-pro" },
      entry({ folder: "folder-work" })
    );
    expect(payload.folder).toBe("folder-pro");
  });

  it("moves an entry back to its group folder when None is selected", () => {
    const payload = entryFromForm(
      "identifiants",
      { username: "ada", password: "x", folder: FOLDER_NONE },
      entry({ folder: "folder-work" })
    );
    expect(payload.folder).toBe("identifiants");
  });

  it("defaults new entries to their group folder and honors a preset user folder", () => {
    expect(entryFromForm("identifiants", { username: "ada", password: "x" }).folder).toBe("identifiants");
    expect(entryFromForm("identifiants", { username: "ada", password: "x", folder: "folder-pro" }).folder).toBe("folder-pro");
    expect(entryFromForm("notes", { title: "L", notes: "c" }).folder).toBe("notes");
    expect(entryFromForm("seeds", { title: "Phantom", seed: "word one two three" }).folder).toBe("seeds");
  });
});
