"use client";

import { Folder, Pencil, Trash2 } from "lucide-react";
import { BUILTIN_FOLDER_NODES, type FolderNode, type VaultEntry } from "@vaultkeepr/core";
import { useVaultLocale } from "../i18n";
import { localizedFolderName } from "./formHelpers";

const BUILTIN_PREFIX = "builtin-";

const bySortOrder = (a: FolderNode, b: FolderNode): number =>
  a.sortOrder - b.sortOrder || a.createdAt - b.createdAt;

export interface FolderTreeRow {
  node: FolderNode;
  depth: number;
  count: number;
}

export function isBuiltinFolderId(folderId: string): boolean {
  return folderId.startsWith(BUILTIN_PREFIX);
}

export function buildTree(
  nodes: FolderNode[] | undefined,
  entries: VaultEntry[],
  tombstones?: Record<string, number>
): FolderTreeRow[] {
  const alive = (nodes ?? []).filter(
    (node) => !node.id.startsWith(BUILTIN_PREFIX) && !tombstones?.[node.id]
  );
  const ids = new Set(alive.map((node) => node.id));
  const childrenByParent = new Map<string, FolderNode[]>();
  const roots: FolderNode[] = [];
  for (const node of alive) {
    if (node.parentId && ids.has(node.parentId)) {
      const siblings = childrenByParent.get(node.parentId) ?? [];
      siblings.push(node);
      childrenByParent.set(node.parentId, siblings);
    } else {
      roots.push(node);
    }
  }
  roots.sort(bySortOrder);
  for (const siblings of childrenByParent.values()) siblings.sort(bySortOrder);
  const countFor = (node: FolderNode) =>
    entries.filter(
      (entry) =>
        entry.folder === node.id ||
        (node.id.startsWith(BUILTIN_PREFIX) && entry.folder === node.id.slice(BUILTIN_PREFIX.length))
    ).length;
  const rows: FolderTreeRow[] = [];
  const push = (node: FolderNode, depth: number) => {
    rows.push({ node, depth, count: countFor(node) });
    for (const child of childrenByParent.get(node.id) ?? []) push(child, depth + 1);
  };
  for (const node of BUILTIN_FOLDER_NODES) rows.push({ node, depth: 0, count: countFor(node) });
  for (const node of roots) push(node, 0);
  return rows;
}

interface FolderTreeProps {
  tree: FolderTreeRow[];
  activeFolderId: string | null;
  onSelect(folderId: string | null): void;
  onRename(node: FolderNode): void;
  onDelete(node: FolderNode): void;
}

export function FolderTree({ tree, activeFolderId, onSelect, onRename, onDelete }: FolderTreeProps) {
  const { t } = useVaultLocale();
  return (
    <div className="flex flex-col gap-0.5">
      <button
        type="button"
        data-testid="folder-item-all"
        onClick={() => onSelect(null)}
        className={`flex min-w-0 items-center gap-2 rounded-vk-sm px-2 py-1.5 text-sm transition ease-vk ${
          activeFolderId === null
            ? "bg-vk-surface-active text-vk-text"
            : "text-vk-muted hover:bg-vk-surface-hover hover:text-vk-text"
        }`}
      >
        <Folder size={14} className="shrink-0" />
        <span className="min-w-0 flex-1 truncate text-left">{t("folderAll")}</span>
      </button>
      {tree.map(({ node, depth, count }) => {
        const builtin = isBuiltinFolderId(node.id);
        const active = activeFolderId === node.id;
        return (
          <div key={node.id} className="group flex items-center gap-1" style={{ paddingLeft: depth * 14 }}>
            <button
              type="button"
              data-testid={`folder-item-${node.id}`}
              onClick={() => onSelect(node.id)}
              className={`flex min-w-0 flex-1 items-center gap-2 rounded-vk-sm px-2 py-1.5 text-sm transition ease-vk ${
                active
                  ? "bg-vk-surface-active text-vk-text"
                  : "text-vk-muted hover:bg-vk-surface-hover hover:text-vk-text"
              }`}
            >
              <Folder size={14} className="shrink-0" />
              <span className="min-w-0 flex-1 truncate text-left">{localizedFolderName(node.id, node.name, t)}</span>
              <span className="vk-chip shrink-0 px-2 py-0.5 text-xs text-vk-muted">{count}</span>
            </button>
            {builtin ? null : (
              <>
                <button
                  type="button"
                  data-testid={`folder-rename-${node.id}`}
                  aria-label={t("folderRename")}
                  onClick={() => onRename(node)}
                  className="shrink-0 rounded-vk-sm p-1 text-vk-muted opacity-0 transition ease-vk hover:text-vk-text focus-visible:opacity-100 group-hover:opacity-100"
                >
                  <Pencil size={13} />
                </button>
                <button
                  type="button"
                  data-testid={`folder-delete-${node.id}`}
                  aria-label={t("folderDelete")}
                  onClick={() => onDelete(node)}
                  className="shrink-0 rounded-vk-sm p-1 text-vk-muted opacity-0 transition ease-vk hover:text-vk-destructive focus-visible:opacity-100 group-hover:opacity-100"
                >
                  <Trash2 size={13} />
                </button>
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}
