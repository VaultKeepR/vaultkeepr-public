import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { Search, X, Key, CreditCard, User, Hash, Copy, ExternalLink } from "lucide-react";
import { useVault } from "../context/VaultContext";
import { useLocale } from "../context/LocaleContext";
import { toast } from "sonner";
import { getFaviconUrl } from "../lib/entries";
import { copyWithAutoClear } from "../lib/secureClipboard";
import type { VaultEntry } from "../types";

function getEntryLabel(entry: VaultEntry): string {
  if (entry.url) {
    try {
      return new URL(
        entry.url.startsWith("http") ? entry.url : `https://${entry.url}`
      ).hostname.replace(/^www\./, "");
    } catch {
      return entry.url;
    }
  }
  return entry.username || "—";
}

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
}

export function CommandPalette({ isOpen, onClose }: CommandPaletteProps) {
  const { entries, setSelectedEntryId, setSettingsOpen } = useVault();
  const { t } = useLocale();
  const [query, setQuery] = useState("");
  const [selectedIdx, setSelectedIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);


  useEffect(() => {
    if (isOpen) {
      setQuery("");
      setSelectedIdx(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [isOpen]);


  const results = useMemo(() => {
    if (!isOpen) return [];
    const q = query.toLowerCase().trim();
    let list = entries;
    if (q) {
      list = list.filter(
        (e) =>
        (e.url || "").toLowerCase().includes(q) ||
        (e.title || "").toLowerCase().includes(q) ||
        (e.username || "").toLowerCase().includes(q) ||
        (e.notes || "").toLowerCase().includes(q) ||
        (e.folder || "").toLowerCase().includes(q) ||
        (e.customGroup || "").toLowerCase().includes(q)
      );
    }
    return list.slice(0, 15);
  }, [entries, query, isOpen]);


  useEffect(() => {
    setSelectedIdx(0);
  }, [query]);


  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const el = list.children[selectedIdx] as HTMLElement | undefined;
    el?.scrollIntoView({ block: "nearest" });
  }, [selectedIdx]);


  const copyToClipboard = useCallback(async (text: string, label: string) => {
    try {
      await copyWithAutoClear(text);
      toast.success(`${label} ${t("common.copied")}`);
    } catch {
      toast.error(t("common.error"));
    }
  }, [t]);

  const openEntry = useCallback(
    (entry: VaultEntry) => {
      setSelectedEntryId(entry.id);
      setSettingsOpen(false);
      onClose();
    },
    [setSelectedEntryId, setSettingsOpen, onClose]
  );

  const openUrl = useCallback(
    (entry: VaultEntry) => {
      if (entry.url) {
        const url = entry.url.startsWith("http") ?
        entry.url :
        `https://${entry.url}`;
        chrome.tabs.create({ url });
      }
      onClose();
    },
    [onClose]
  );


  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIdx((prev) => Math.min(prev + 1, results.length - 1));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIdx((prev) => Math.max(prev - 1, 0));
      } else if (e.key === "Enter") {
        e.preventDefault();
        const entry = results[selectedIdx];
        if (entry) openEntry(entry);
      } else if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    },
    [results, selectedIdx, openEntry, onClose]
  );

  if (!isOpen) return null;

  return (
    <div className="cmd-palette-overlay" onClick={onClose}>
      <div
        className="cmd-palette"
        onClick={(e) => e.stopPropagation()}>
        
        {}
        <div className="cmd-palette-header">
          <Search size={16} className="cmd-palette-search-icon" />
          <input
            ref={inputRef}
            type="text"
            className="cmd-palette-input"
            placeholder={t("commandPalette.searchPlaceholder")}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            autoComplete="off"
            spellCheck={false} />
          
          <button type="button" className="cmd-palette-close" onClick={onClose}>
            <X size={14} />
          </button>
        </div>

        {}
        <div className="cmd-palette-results" ref={listRef}>
          {results.length === 0 ?
          <span>{query ? t("commandPalette.noResultsFound").replace("{query}", query) : t("commandPalette.typeToSearch")}</span> :

          results.map((entry, idx) => {
            const isCard = entry.folder === "cartes";
            const isIdentity = entry.folder === "identites";
            const isNote = entry.folder === "notes";
            const isSelected = idx === selectedIdx;
            const icon = !isCard && !isIdentity && !isNote && getFaviconUrl(entry.url);

            return (
              <div
                key={entry.id}
                className={`cmd-palette-row ${isSelected ? "selected" : ""}`}
                onMouseEnter={() => setSelectedIdx(idx)}
                onClick={() => openEntry(entry)}>
                
                  {}
                  <div className="cmd-palette-row-icon">
                    {isCard ?
                  <CreditCard size={16} /> :
                  isIdentity ?
                  <User size={16} /> :
                  isNote ?
                  <Hash size={16} /> :
                  icon ?
                  <img src={icon} alt="" className="cmd-palette-favicon" /> :

                  <Key size={16} />
                  }
                  </div>

                  {}
                  <div className="cmd-palette-row-info">
                    <div className="cmd-palette-row-title">
                      {getEntryLabel(entry)}
                    </div>
                    {entry.username &&
                  <div className="cmd-palette-row-sub">{entry.username}</div>
                  }
                  </div>

                  {}
                  <div className="cmd-palette-row-actions">
                    {entry.password &&
                  <button
                    type="button"
                    className="cmd-palette-action"
                    title={t("commandPalette.copyPassword")}
                    onClick={(e) => {
                      e.stopPropagation();
                      copyToClipboard(entry.password, t("common.password"));
                    }}>
                    
                        <Key size={12} />
                      </button>
                  }
                    {entry.username &&
                  <button
                    type="button"
                    className="cmd-palette-action"
                    title={t("commandPalette.copyUsername")}
                    onClick={(e) => {
                      e.stopPropagation();
                      copyToClipboard(entry.username, t("addForm.username"));
                    }}>
                    
                        <Copy size={12} />
                      </button>
                  }
                    {entry.url &&
                  <button
                    type="button"
                    className="cmd-palette-action"
                    title={t("commandPalette.openUrl")}
                    onClick={(e) => {
                      e.stopPropagation();
                      openUrl(entry);
                    }}>
                    
                        <ExternalLink size={12} />
                      </button>
                  }
                  </div>
                </div>);

          })
          }
        </div>

        {}
        <div className="cmd-palette-footer">
          <div className="cmd-palette-footer-left">
            <span>
              <kbd>↑</kbd> <kbd>↓</kbd> {t("commandPalette.shortcutNavigate")}
            </span>
            <span>
              <kbd>↵</kbd> {t("commandPalette.shortcutOpen")}
            </span>
            <span>
              <kbd>esc</kbd> {t("commandPalette.shortcutClose")}
            </span>
          </div>
          <div className="cmd-palette-footer-right">
            {results.length === 1 ? t("commandPalette.resultsCount").replace("{count}", "1") : t("commandPalette.resultsCountPlural").replace("{count}", String(results.length))}
          </div>
        </div>
      </div>
    </div>);

}