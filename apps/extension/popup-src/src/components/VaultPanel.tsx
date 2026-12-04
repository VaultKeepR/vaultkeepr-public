import { useRef, useEffect, useCallback, useMemo, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  User,
  FileText,
  KeyRound,
  Star,
  Wallet,
  ChevronRight,
  Clock,
  Search } from
"lucide-react";
import { cleanEntryTitle } from "@vaultkeepr/core";
import { usePanicMode } from "../lib/panicMode";
import { useVault } from "../context/VaultContext";
import { useLocale } from "../context/LocaleContext";
import { ENTRY_GROUPS, DEFAULT_GROUP, type GroupId, type SortFilter } from "../types";
import {
  entryToIdentity,
  getDisplaySiteName,
  getSiteName,
  getFaviconUrl } from
"../lib/entries";
import { getCardBrand } from "../lib/cards";
import { useDemoMode } from "../context/DemoContext";
import { maskEmail, maskUsername, maskNotes } from "../lib/demo";
import { CardBrandLogo } from "./CardBrandLogo";
import { getTagHexColor } from "../lib/tags";
import { FolderTree } from "./FolderTree";
import { touchRecentEntry, getRecentEntryIds } from "../lib/recentEntries";

const groupLabelKey: Record<string, string> = {
  identifiants: "addForm.groupIdentifiants",
  cartes: "addForm.groupCartes",
  notes: "addForm.groupNotes",
  identites: "addForm.groupIdentites",
  passkeys: "passkey.folder",
  seeds: "addForm.groupSeeds",
  api: "listScreen.apiKeys"
};

interface Props {
  onSelectEntry: (id: string) => void;
}

export function VaultPanel({ onSelectEntry }: Props) {
  const { t } = useLocale();
  const panicBlur = usePanicMode() ? " vk-panic-blur" : "";
  const {
    entries,
    filteredEntries,
    selectedEntryId,
    setSelectedEntryId,
    currentGroup,
    setCurrentGroup,
    sortFilter,
    setSortFilter,
    pageHost,
    matchingCount,
    showEmptySiteMessage,
    isOnSiteWithDomain,
    showFavoritesOnly,
    setShowFavoritesOnly,
    showAllIdentifiers,
    setShowAllIdentifiers,
    selectedTag,
    setSelectedTag,
    searchQuery,
    setSearchQuery,
    customFolders
  } = useVault();
  const { isDemoMode, demoEntries } = useDemoMode();
  const reduceMotion = useReducedMotion();
  const listRef = useRef<HTMLDivElement>(null);


  const effectiveEntries = isDemoMode ? demoEntries : entries;
  const [showRecentsOnly, setShowRecentsOnly] = useState(false);
  const [recentIds, setRecentIds] = useState<string[]>([]);

  const effectiveFiltered = useMemo(() => {
    const base = isDemoMode ?
    demoEntries.filter((e) => (e.folder || "identifiants") === currentGroup) :
    filteredEntries;
    if (!showRecentsOnly || !recentIds.length) return base;
    return base.filter((e) => recentIds.includes(e.id));
  }, [isDemoMode, demoEntries, filteredEntries, showRecentsOnly, recentIds, currentGroup]);

  useEffect(() => {
    getRecentEntryIds(effectiveEntries.map((e) => e.id), 12).then(setRecentIds).catch(() => {});
  }, [effectiveEntries]);

  const allTags = useMemo(() => {
    const tags = new Set<string>();
    effectiveEntries.forEach((e) => (e.tags || []).forEach((t) => tags.add(t)));
    return Array.from(tags).sort();
  }, [effectiveEntries]);

  useEffect(() => {
    if (!listRef.current) return;
    const items = listRef.current.querySelectorAll(".entry-card");
    const activeIdx = filteredEntries.findIndex(
      (e) => e.id === selectedEntryId
    );
    items[activeIdx]?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [selectedEntryId, filteredEntries]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      const idx = filteredEntries.findIndex((en) => en.id === selectedEntryId);
      if (e.key === "ArrowDown") {
        e.preventDefault();
        filteredEntries[Math.min(idx + 1, filteredEntries.length - 1)]?.id &&
        setSelectedEntryId(
          filteredEntries[Math.min(idx + 1, filteredEntries.length - 1)].id
        );
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        filteredEntries[Math.max(idx - 1, 0)]?.id &&
        setSelectedEntryId(filteredEntries[Math.max(idx - 1, 0)].id);
      } else if (e.key === "Enter" && selectedEntryId) {
        onSelectEntry(selectedEntryId);
      } else if (e.key === "Escape") {
        e.preventDefault();
        setSelectedEntryId(null);
      }
    },
    [selectedEntryId, filteredEntries, setSelectedEntryId, onSelectEntry]
  );

  const SORT_OPTIONS: {id: SortFilter;labelKey: string;}[] = [
  { id: "default", labelKey: "listPane.sortDefault" },
  { id: "mostUsed", labelKey: "listPane.sortMostUsed" },
  { id: "lastSaved", labelKey: "listPane.sortLastSaved" }];


  return (
    <div className="vault-panel">
      {}
      <div className="vault-search-wrap">
        <Search size={14} className="vault-search-icon" />
        <input
          type="text"
          className="vault-search-input"
          placeholder={t("header.searchPlaceholder")}
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          autoComplete="off" />
        
        {searchQuery &&
        <button
          type="button"
          className="vault-search-clear"
          onClick={() => setSearchQuery("")}>
          
            ×
          </button>
        }
      </div>

      {}
      <div className="vault-group-pills">
        {ENTRY_GROUPS.map((g) => {
          const count = effectiveEntries.filter(
            (e) => (e.folder || DEFAULT_GROUP) === g.id
          ).length;
          return (
            <button
              key={g.id}
              type="button"
              className={`vault-group-pill${currentGroup === g.id ? " active" : ""}`}
              onClick={() => {
                setCurrentGroup(g.id);
                setSelectedEntryId(null);
              }}>
              
              {t(groupLabelKey[g.id] || "common.add")}
              <span className="vault-group-pill-count">{count}</span>
            </button>);

        })}
      </div>

      {}
      {customFolders && customFolders.length > 0 &&
      <div style={{ padding: "4px 8px" }}>
          <FolderTree
          folderTree={customFolders.map((name, i) => ({
            id: name,
            name,
            parentId: null,
            sortOrder: i,
            createdAt: 0
          }))}
          currentFolder={currentGroup}
          onSelectFolder={(folderId) => {
            setCurrentGroup(folderId as GroupId);
            setSelectedEntryId(null);
          }}
          compact />
        
        </div>
      }

      {}
      <div className="vault-filters-row">
        <button
          type="button"
          className={`vault-filter-chip${showFavoritesOnly ? " active-gold" : ""}`}
          onClick={() => {
            setShowFavoritesOnly(!showFavoritesOnly);
            setSelectedTag(null);
            setSelectedEntryId(null);
          }}>
          
          <Star
            size={11}
            fill={showFavoritesOnly ? "#f59e0b" : "none"}
            color={showFavoritesOnly ? "#f59e0b" : "currentColor"} />
          
          {t("listPane.favorites")}
        </button>
        <button
          type="button"
          className={`vault-filter-chip${showRecentsOnly ? " active" : ""}`}
          onClick={() => {
            setShowRecentsOnly(!showRecentsOnly);
            setSelectedTag(null);
            setShowFavoritesOnly(false);
            setSelectedEntryId(null);
          }}>

          <Clock size={11} />

          {t("listPane.recent")}
        </button>
        {allTags.map((tag) =>
        <button
          key={tag}
          type="button"
          className={`vault-filter-chip${selectedTag === tag ? " active" : ""}`}
          onClick={() => {
            setSelectedTag(selectedTag === tag ? null : tag);
            setShowFavoritesOnly(false);
            setSelectedEntryId(null);
          }}>
          
            #{tag}
          </button>
        )}
        <select
          className="vault-sort-select"
          value={sortFilter}
          onChange={(e) => setSortFilter(e.target.value as SortFilter)}
          title={t("listPane.sortDefault")}>
          
          {SORT_OPTIONS.map((o) =>
          <option key={o.id} value={o.id}>
              {t(o.labelKey)}
            </option>
          )}
        </select>
      </div>

      {}
      {isOnSiteWithDomain && matchingCount > 0 &&
      <div className="vault-site-banner">
          <span className="vault-site-dot" />
          <span>{pageHost}</span>
          <span className="vault-site-count">{matchingCount}</span>
        </div>
      }

      {}
      <div
        className="vault-entries"
        ref={listRef}
        tabIndex={0}
        onKeyDown={handleKeyDown}
        role="listbox">
        
        {!isDemoMode && showEmptySiteMessage &&
        <div className="vault-empty-site">
            <p>{t("listPane.noCredentialsForSite")}</p>
            <button
            type="button"
            className="vault-show-all-link"
            onClick={() => {
              setShowAllIdentifiers(true);
              setSelectedEntryId(null);
            }}>
            
              {t("listPane.viewAll")}
            </button>
          </div>
        }
        {effectiveFiltered.length === 0 && !showEmptySiteMessage &&
        <div className="vault-empty-msg">{t("listPane.noResult")}</div>
        }

        {effectiveFiltered.map((entry, i) => {
          const group = (entry.folder || DEFAULT_GROUP) as string;
          const isIdentity = group === "identites";
          const isCard = group === "cartes";
          const isNote = group === "notes";
          const isApi = group === "api";
          const isPasskey =
          group === "passkeys" || (entry as any).type === "passkey";
          const identity = isIdentity ? entryToIdentity(entry) : null;

          let title: string,
            sub: string,
            icon: React.ReactNode,
            accent = "var(--vk-text-muted)";

          if (identity) {
            title =
            [identity.firstName, identity.lastName].
            filter(Boolean).
            join(" ") || t("detailPane.noName");
            if (isDemoMode) title = t("common.demoUser");
            sub = identity.email || "—";
            if (isDemoMode && identity.email) sub = maskEmail(sub);
            icon = <User size={18} strokeWidth={2} />;
            accent = "#8b5cf6";
          } else if (isPasskey) {
            const rpName =
            (entry as any).rpName || entry.url || t("passkey.label");
            title = rpName;
            sub = entry.username || "—";
            if (isDemoMode && entry.username) sub = maskUsername(sub);
            icon = <KeyRound size={18} strokeWidth={2} />;
            accent = "var(--vk-accent)";
          } else if (isCard) {
            title = entry.username || t("detailPane.card") + " •••• ****";
            if (isDemoMode && entry.username) title = t("common.demoCard");
            sub = "";
            const cardBrand = getCardBrand(entry.password || "");
            icon = cardBrand ?
            <CardBrandLogo brand={cardBrand} size={22} /> :

            <KeyRound size={18} strokeWidth={2} />;

          } else if (isNote) {
            const nt =
            (entry.username || "").trim() ||
            (entry.notes || "").slice(0, 30).trim() ||
            t("detailPane.noTitle");
            title = nt.length > 30 ? nt.slice(0, 30) + "…" : nt;
            if (isDemoMode) title = t("common.demoNote");
            sub =
            (entry.notes || "").slice(0, 50).trim() + (
            (entry.notes || "").length > 50 ? "…" : "") || "—";
            if (isDemoMode) sub = maskNotes(sub);
            icon = <FileText size={18} strokeWidth={2} />;
            accent = "#10b981";
          } else if (isApi) {
            title =
            (entry.title || "").trim() ||
            (entry.url ? getDisplaySiteName(entry.url) : t("listScreen.apiKeys"));
            if (isDemoMode) title = t("listScreen.apiKeys");
            sub = entry.url ? getDisplaySiteName(entry.url) : "";
            icon = <KeyRound size={18} strokeWidth={2} />;
            accent = "#38bdf8";
          } else if (group === "seeds") {
            let seedData: any = {};
            try {
              seedData = entry.notes ? JSON.parse(entry.notes) : {};
            } catch {}
            title =
            seedData.walletName ||
            (entry.username || "").trim() ||
            t("seed.cryptoSeedTitle") ||
            "Seed";
            if (isDemoMode) title = "Crypto Seed";
            sub = "BIP-39";
            icon = <Wallet size={18} strokeWidth={2} />;
            accent = "#f59e0b";
          } else {
            const rawTitle = entry.url ?
            getDisplaySiteName(entry.url) :
            entry.username || t("detailPane.noName");
            title =
            cleanEntryTitle(rawTitle.trim(), (entry as any).urls?.[0]?.uri || entry.url).
            trim() || rawTitle.trim() || t("detailPane.noName");
            sub = entry.username || (entry.url ? getSiteName(entry.url) : "—");
            if (isDemoMode && entry.username) sub = t("common.demoLogin");
            const favicon = getFaviconUrl(entry.url || "");
            const domain = entry.url ? getDisplaySiteName(entry.url) : "";
            const letter = (domain[0] || title[0] || "?").toUpperCase();
            const hue =
            domain.split("").reduce((a, c) => a + c.charCodeAt(0), 0) % 360;
            icon = favicon ?
            <span className="entry-favicon-wrap">
                <img
                src={favicon}
                alt=""
                loading="lazy"
                width={18}
                height={18}
                onError={(e) => {
                  e.currentTarget.style.display = "none";
                  (
                  e.currentTarget.nextElementSibling as HTMLElement)?.
                  style.removeProperty("display");
                }} />
              
                <span
                className="letter-avatar"
                style={{ display: "none", background: `hsl(${hue},50%,30%)` }}>
                
                  {letter}
                </span>
              </span> :

            <span
              className="letter-avatar"
              style={{ background: `hsl(${hue},50%,30%)` }}>
              
                {letter}
              </span>;

          }

          const isSelected = entry.id === selectedEntryId;

          return (
            <motion.button
              key={entry.id}
              type="button"
              className={`entry-card${isSelected ? " selected" : ""}`}
              role="option"
              aria-selected={isSelected}
              onClick={() => {
                void touchRecentEntry(entry.id);
                setSelectedEntryId(entry.id);
                onSelectEntry(entry.id);
              }}
              initial={reduceMotion ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={
              reduceMotion ?
              { duration: 0 } :
              {
                type: "spring",
                stiffness: 400,
                damping: 32,
                delay: Math.min(i * 0.025, 0.2)
              }
              }>
              
              <span className="entry-card-icon" style={{ color: accent }}>
                {icon}
              </span>
              <span className="entry-card-text">
                <span className={`entry-card-title${panicBlur ? " vk-panic-blur" : ""}`}>{title}</span>
                {sub && <span className={`entry-card-sub${panicBlur ? " vk-panic-blur" : ""}`}>{sub}</span>}
                {entry.tags && entry.tags.length > 0 &&
                <span className="entry-card-tags">
                    {entry.tags.slice(0, 3).map((tag: string) =>
                  <span
                    key={tag}
                    className="entry-card-tag"
                    style={{
                      color: getTagHexColor(tag),
                      background: `${getTagHexColor(tag)}15`,
                      borderColor: `${getTagHexColor(tag)}30`
                    }}>
                    
                        {tag}
                      </span>
                  )}
                  </span>
                }
              </span>
              {entry.totpSecret &&
              <span
                className="entry-card-totp-badge"
                data-testid="list-totp-badge"
                title={t("listPane.totpBadge")}
                aria-label={t("listPane.totpBadge")}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  padding: "2px 6px",
                  borderRadius: 999,
                  border: "1px solid var(--vk-border)",
                  color: "var(--vk-accent)",
                  lineHeight: 1,
                  flexShrink: 0
                }}>
                
                <Clock size={14} />
              </span>
              }
              <ChevronRight size={14} className="entry-card-arrow" />
            </motion.button>);

        })}

        {!isDemoMode && isOnSiteWithDomain && matchingCount > 0 &&
        <div className="vault-separator-row">
            <button
            type="button"
            className="vault-show-all-link"
            onClick={() => {
              setShowAllIdentifiers(!showAllIdentifiers);
              setSelectedEntryId(null);
            }}>
            
              {showAllIdentifiers ?
            `${t("listPane.thisSiteOnly")} (${matchingCount})` :
            t("listPane.viewAll")}
            </button>
          </div>
        }
      </div>
    </div>);

}