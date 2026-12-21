"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, Plus } from "lucide-react";
import { useVault } from "@/lib/vault-web/useVault";
import { useToasts } from "@vaultkeepr/ui";
import {
  addEntry,
  createFolder,
  deleteUserFolder,
  removeEntry,
  renameFolder,
  updateEntry,
  type FolderNode,
  type Vault,
  type VaultEntry
} from "@vaultkeepr/core";
import { Button, ConfirmDialog, SectionHeader } from "@vaultkeepr/ui";
import { EntryListPane } from "./EntryListPane";
import { EntryDetailPane } from "./EntryDetailPane";
import { EntryFormModal } from "./EntryFormModal";
import { FolderTree, buildTree, isBuiltinFolderId } from "./FolderTree";
import { AddGroupModal } from "./AddGroupModal";
import { SecurityBadge } from "./SecurityBadge";
import { FOLDER_NONE } from "./formHelpers";
import { useVaultLocale } from "../i18n";

const BUILTIN_PREFIX = "builtin-";

interface FolderModalState {
  mode: "create" | "rename";
  node?: FolderNode;
}

export interface VaultMainScreenProps {
  selectedId: string | null;
  onSelectEntry(id: string | null): void;
  creating: boolean;
  onCreatingChange(creating: boolean): void;
  activeFolderId: string | null;
  onSelectFolder(folderId: string | null): void;
  onOpenTools(): void;
}

export function VaultMainScreen({
  selectedId,
  onSelectEntry,
  creating,
  onCreatingChange,
  activeFolderId,
  onSelectFolder,
  onOpenTools
}: VaultMainScreenProps) {
  const { t } = useVaultLocale();
  const { state, masterKey, saveVault } = useVault();
  const { push } = useToasts();
  const [editing, setEditing] = useState<VaultEntry | null>(null);
  const [saveError, setSaveError] = useState(false);
  const [saveFlash, setSaveFlash] = useState<"ok" | "fail" | null>(null);
  const [folderModal, setFolderModal] = useState<FolderModalState | null>(null);
  const [folderToDelete, setFolderToDelete] = useState<FolderNode | null>(null);
  const vault = state.vault;

  useEffect(() => {
    if (!saveFlash) return;
    const id = window.setTimeout(() => setSaveFlash(null), 4000);
    return () => window.clearTimeout(id);
  }, [saveFlash]);

  const selected = useMemo(
    () => vault?.entries.find((e) => e.id === selectedId) ?? null,
    [vault, selectedId]
  );

  const tree = useMemo(
    () => buildTree(vault?.folderTree, vault?.entries ?? [], vault?.folderTombstones),
    [vault]
  );

  const folderOptions = useMemo(
    () => [
      { value: FOLDER_NONE, label: t("folderNone") },
      ...tree
        .filter((row) => !isBuiltinFolderId(row.node.id))
        .map(({ node }) => ({ value: node.id, label: node.name }))
    ],
    [tree, t]
  );

  const activeFolder = useMemo(() => {
    if (!activeFolderId) return null;
    return activeFolderId.startsWith(BUILTIN_PREFIX)
      ? activeFolderId.slice(BUILTIN_PREFIX.length)
      : activeFolderId;
  }, [activeFolderId]);
  if (state.status !== "unlocked" || !vault || !masterKey) return null;

  const commit = async (next: Vault): Promise<boolean> => {
    try {
      await saveVault(next);
    } catch {
      setSaveError(true);
      setSaveFlash("fail");
      push(t("saveFailedToast"), "danger");
      return false;
    }
    setSaveError(false);
    setSaveFlash("ok");
    push(t("savedToast"), "success");
    return true;
  };

  const submitFolderModal = async (name: string): Promise<void> => {
    if (folderModal?.mode === "rename" && folderModal.node) {
      await commit(renameFolder(vault, folderModal.node.id, name));
      return;
    }
    await commit(createFolder(vault, name));
  };

  const confirmFolderDelete = async (): Promise<void> => {
    if (!folderToDelete) return;
    const folderId = folderToDelete.id;
    const ok = await commit(deleteUserFolder(vault, folderId));
    setFolderToDelete(null);
    if (ok && activeFolderId === folderId) onSelectFolder(null);
  };

  return (
    <div className="flex w-full flex-col md:h-full md:min-h-0 md:flex-1 md:flex-row">
      <aside className="vk-glass flex w-full shrink-0 flex-col gap-4 border-x-0 border-t-0 border-b p-4 md:min-h-0 md:w-80 md:border-b-0 md:border-r">
        {saveError || state.error ? (
          <p data-testid="vault-error" role="alert" className="text-sm text-vk-destructive">
            {t("errorGeneric")}
          </p>
        ) : null}
        {saveFlash ? (
          <p
            data-testid="save-toast"
            role="status"
            className={`text-sm ${saveFlash === "ok" ? "text-vk-success" : "text-vk-destructive"}`}
          >
            {saveFlash === "ok" ? t("savedToast") : t("saveFailedToast")}
          </p>
        ) : null}
        <div className="flex flex-col gap-2">
          <SectionHeader
            title={t("foldersTitle")}
            action={
              <Button
                type="button"
                data-testid="folder-add"
                aria-label={t("folderNew")}
                onClick={() => setFolderModal({ mode: "create" })}
                variant="ghost"
                size="icon"
              >
                <Plus size={14} />
              </Button>
            }
          />
          <FolderTree
            tree={tree}
            activeFolderId={activeFolderId}
            onSelect={onSelectFolder}
            onRename={(node) => setFolderModal({ mode: "rename", node })}
            onDelete={setFolderToDelete}
          />
        </div>
        <SecurityBadge entries={vault.entries} onOpenTools={onOpenTools} />
        <div className="mt-auto flex gap-2">
          <Button variant="accent-ink"
            type="button"
            onClick={() => onCreatingChange(true)}
            data-testid="add-entry"
            className="flex-1"
          >
            {t("addEntry")}
          </Button>
        </div>
      </aside>
      <section className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto p-4 md:p-6">
        {selected ? (
          <>
            <div className="mb-3">
              <Button
                type="button"
                data-testid="detail-back"
                onClick={() => onSelectEntry(null)}
                variant="secondary"
                size="sm"
                className="flex w-fit gap-1.5 text-vk-muted hover:text-vk-text"
              >
                <ChevronLeft size={14} />
                {t("back")}
              </Button>
            </div>
            <div className="flex min-h-0 flex-1 items-start justify-center gap-6">
              <div className="w-full min-w-0 max-w-2xl">
                <EntryDetailPane
                  key={selected.id}
                  entry={selected}
                  vault={vault}
                  commit={commit}
                  onEdit={() => setEditing(selected)}
                  onDelete={async () => {
                    const ok = await commit(removeEntry(vault, selected.id));
                    if (ok) onSelectEntry(null);
                  }}
                />
              </div>
            </div>
          </>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col items-center">
            <div className="w-full max-w-2xl">
              <EntryListPane
                entries={vault.entries}
                selectedId={selectedId}
                onSelect={onSelectEntry}
                activeFolder={activeFolder}
              />
            </div>
          </div>
        )}
      </section>
      {(creating || editing) && (
        <EntryFormModal
          initial={editing}
          folderOptions={folderOptions}
          defaultFolderId={
            activeFolderId && !activeFolderId.startsWith(BUILTIN_PREFIX) ? activeFolderId : undefined
          }
          onClose={() => {
            onCreatingChange(false);
            setEditing(null);
          }}
          onSubmit={async (values) => {
            if (editing) {
              if (await commit(updateEntry(vault, editing.id, values))) setEditing(null);
              return;
            }
            if (await commit(addEntry(vault, values))) onCreatingChange(false);
          }}
        />
      )}
      <AddGroupModal
        open={folderModal !== null}
        title={folderModal?.mode === "rename" ? t("folderRename") : t("addGroupTitle")}
        initialName={folderModal?.mode === "rename" ? (folderModal.node?.name ?? "") : ""}
        onClose={() => setFolderModal(null)}
        onSubmit={submitFolderModal}
      />
      <ConfirmDialog
        open={folderToDelete !== null}
        title={t("folderDelete")}
        body={t("folderDeleteConfirm")}
        confirmLabel={t("deleteEntry")}
        cancelLabel={t("cancel")}
        destructive
        confirmTestId="folder-delete-confirm"
        onConfirm={confirmFolderDelete}
        onCancel={() => setFolderToDelete(null)}
      />
    </div>
  );
}
