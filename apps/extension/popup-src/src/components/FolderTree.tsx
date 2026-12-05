import { ChevronRight, CreditCard, FileText, Fingerprint, Folder, KeyRound, Plus, Sprout, User } from "lucide-react";
import { BUILTIN_FOLDER_NODES } from "@vaultkeepr/core";
import type { FolderNode } from "@vaultkeepr/core";
import { useLocale } from "../context/LocaleContext";

interface FolderTreeProps {
  folderTree?: FolderNode[];
  currentFolder: string;
  onSelectFolder: (folderId: string) => void;
  onCreateFolder?: () => void;
  compact?: boolean;
}

const FOLDER_ICONS: Record<string, typeof Folder> = {
  identifiants: KeyRound,
  cartes: CreditCard,
  notes: FileText,
  identites: User,
  seeds: Sprout,
  passkeys: Fingerprint,
  api: KeyRound
};

const BUILTIN_LABEL_KEY: Record<string, string> = {
  identifiants: "addForm.groupIdentifiants",
  cartes: "addForm.groupCartes",
  notes: "addForm.groupNotes",
  identites: "addForm.groupIdentites",
  seeds: "addForm.groupSeeds",
  passkeys: "passkey.folder",
  api: "listScreen.apiKeys"
};

export function FolderTree({
  folderTree,
  currentFolder,
  onSelectFolder,
  onCreateFolder,
  compact = false
}: FolderTreeProps) {
  const { t } = useLocale();
  const userFolders = (folderTree ?? []).filter(
    (n) => !n.id.startsWith("builtin-")
  );


  const rootNodes = userFolders.filter((n) => !n.parentId);
  const getChildren = (parentId: string) =>
  userFolders.filter((n) => n.parentId === parentId);

  const renderNode = (node: FolderNode, depth: number) => {
    const isActive = currentFolder === node.id;
    const Icon = FOLDER_ICONS[node.id] ?? Folder;
    const children = getChildren(node.id);

    return (
      <div key={node.id}>
        <button
          type="button"
          onClick={() => onSelectFolder(node.id)}
          style={{
            display: "flex",
            alignItems: "center",
            gap: compact ? 4 : 6,
            width: "100%",
            padding: compact ? "4px 8px" : "6px 10px",
            paddingLeft: `${(depth + 1) * (compact ? 10 : 12)}px`,
            border: "none",
            borderRadius: compact ? 6 : 8,
            cursor: "pointer",
            background: isActive ?
            "var(--vk-accent-soft)" :
            "transparent",
            color: isActive ? "var(--vk-accent)" : "var(--vk-text-muted)",
            fontSize: compact ? 11 : 12,
            fontWeight: isActive ? 600 : 400,
            textAlign: "left" as const,
            transition: "background 0.15s ease"
          }}>
          
          <Icon size={compact ? 10 : 12} style={{ flexShrink: 0, opacity: 0.75 }} />
          <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {node.name}
          </span>
        </button>
        {children.map((child) => renderNode(child, depth + 1))}
      </div>);

  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
      {}
      {BUILTIN_FOLDER_NODES.map((node) => {
        const isActive = currentFolder === node.id;
        const Icon = FOLDER_ICONS[node.id] ?? Folder;
        return (
          <button
            key={node.id}
            type="button"
            onClick={() => onSelectFolder(node.id)}
            style={{
              display: "flex",
              alignItems: "center",
              gap: compact ? 4 : 6,
              width: "100%",
              padding: compact ? "4px 8px" : "6px 10px",
              border: "none",
              borderRadius: compact ? 6 : 8,
              cursor: "pointer",
              background: isActive ?
              "var(--vk-accent-soft)" :
              "transparent",
              color: isActive ? "var(--vk-accent)" : "var(--vk-text-muted)",
              fontSize: compact ? 11 : 12,
              fontWeight: isActive ? 600 : 400,
              textAlign: "left" as const,
              transition: "background 0.15s ease"
            }}>
            
            <Icon size={compact ? 10 : 12} style={{ flexShrink: 0, opacity: 0.75 }} />
            <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {BUILTIN_LABEL_KEY[node.id] ? t(BUILTIN_LABEL_KEY[node.id]) : node.name}
            </span>
            {isActive &&
            <ChevronRight
              size={compact ? 10 : 12}
              style={{ flexShrink: 0, opacity: 0.6 }} />

            }
          </button>);

      })}

      {}
      {userFolders.length > 0 &&
      <>
          <div
          style={{
            fontSize: 9,
            fontWeight: 700,
            textTransform: "uppercase",
            letterSpacing: "0.08em",
            color: "var(--vk-text-muted)",
            padding: compact ? "4px 8px 2px" : "6px 10px 4px",
            opacity: 0.5
          }}>
          
            {t("cloud.folders")}
          </div>
          {rootNodes.map((node) => renderNode(node, 0))}
        </>
      }

      {}
      {onCreateFolder &&
      <button
        type="button"
        onClick={onCreateFolder}
        style={{
          display: "flex",
          alignItems: "center",
          gap: 4,
          width: "100%",
          padding: compact ? "4px 8px" : "6px 10px",
          border: "1px dashed rgba(255,255,255,0.08)",
          borderRadius: compact ? 6 : 8,
          cursor: "pointer",
          background: "transparent",
          color: "var(--vk-text-muted)",
          fontSize: compact ? 10 : 11,
          opacity: 0.6,
          textAlign: "left" as const
        }}>
        
          <Plus size={compact ? 10 : 12} />
          {t("cloud.createFolder")}
        </button>
      }
    </div>);

}