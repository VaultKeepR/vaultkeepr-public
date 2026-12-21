"use client";

import { useEffect, useState } from "react";
import { Clock } from "lucide-react";
import { EmptyState, Input, ListItem, SectionHeader } from "@vaultkeepr/ui";
import { getEntryGroupLabel, cleanEntryTitle, type VaultEntry } from "@vaultkeepr/core";
import { FAVORITES_GROUP_ID, groupEntries, sortEntries, useTOTPList, type ListSortMode } from "./useTOTPList";
import { getTagColor } from "./tagColors";
import { getEntryTitle } from "./entryLabel";
import { SiteAvatar } from "./SiteAvatar";
import { localizedFolderName } from "./formHelpers";
import { useVaultLocale } from "../i18n";
import { PANIC_BLUR_CLASS, useSettings } from "./settingsStore";

const LIST_SORT_STORAGE_KEY = "vaultKeeperListSort";

interface EntryListPaneProps {
  entries: VaultEntry[];
  selectedId: string | null;
  onSelect(id: string): void;
  activeFolder?: string | null;
}

function entryDomain(entry: VaultEntry): string {
  const candidates = [entry.url, ...(entry.urls ?? []).map((u) => u.uri)];
  for (const raw of candidates) {
    if (!raw) continue;
    try {
      const parsed = new URL(raw.includes("://") ? raw : `https://${raw}`);
      const host = parsed.hostname.replace(/^www\./, "");
      if (host) return host;
    } catch {}
  }
  return "";
}

function primaryUrl(entry: VaultEntry): string | undefined {
  return entry.urls?.[0]?.uri || entry.url || undefined;
}

export function EntryListPane({ entries, selectedId, onSelect, activeFolder = null }: EntryListPaneProps) {
  const { t } = useVaultLocale();
  const { settings } = useSettings();
  const blurClass = settings.panicMode ? PANIC_BLUR_CLASS : "";
  const [query, setQuery] = useState("");
  const [sortMode, setSortModeState] = useState<ListSortMode>("recent");
  const totps = useTOTPList(entries);

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(LIST_SORT_STORAGE_KEY);
      if (stored === "az" || stored === "za") setSortModeState(stored);
    } catch {}
  }, []);

  const setSortMode = (mode: ListSortMode) => {
    setSortModeState(mode);
    try {
      window.localStorage.setItem(LIST_SORT_STORAGE_KEY, mode);
    } catch {}
  };

  const normalized = query.trim().toLowerCase();
  const scoped = activeFolder ? entries.filter((entry) => entry.folder === activeFolder) : entries;
  const filtered = normalized
    ? scoped.filter((entry) => {
        const display = cleanEntryTitle(getEntryTitle(entry) || entry.username, primaryUrl(entry));
        return (
          (entry.title ?? "").toLowerCase().includes(normalized) ||
          (getEntryTitle(entry) || "").toLowerCase().includes(normalized) ||
          display.toLowerCase().includes(normalized) ||
          entry.username.toLowerCase().includes(normalized)
        );
      })
    : scoped;
  const groups = groupEntries(sortEntries(filtered, sortMode));

  const groupLabel = (groupId: string) =>
    groupId === FAVORITES_GROUP_ID
      ? t("groupFavoris")
      : localizedFolderName(groupId, getEntryGroupLabel(groupId), t);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <SectionHeader title={t("navVault")} />
      <div className="flex gap-2">
        <Input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("searchPlaceholder")}
          className="min-w-0 flex-1 px-3 py-2"
        />
        <select
          data-testid="list-sort"
          aria-label={t("listSortLabel")}
          value={sortMode}
          onChange={(e) => setSortMode(e.target.value as ListSortMode)}
          className="shrink-0 rounded-vk-sm border border-vk-border bg-vk-surface px-2 py-2 text-xs text-vk-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vk-accent"
        >
          <option value="recent">{t("listSortRecent")}</option>
          <option value="az">{t("listSortAz")}</option>
          <option value="za">{t("listSortZa")}</option>
        </select>
      </div>
      {filtered.length === 0 ? <EmptyState title={t("noEntries")} /> : (
        <ul className="scrollbar-none flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto pr-1">
          {groups.map((group) => (
            <li key={group.groupId} className="flex flex-col gap-1">
              <div data-testid={`list-group-${group.groupId}`}>
                <SectionHeader title={groupLabel(group.groupId)} />
              </div>
              <ul className="flex flex-col gap-1">
                {group.entries.map((entry) => {
                  const totp = totps.get(entry.id);
                  const domain = entryDomain(entry);
                  const secondary = domain
                    ? entry.username
                      ? `${entry.username} · ${domain}`
                      : domain
                    : entry.username;
                  const displayTitle =
                    cleanEntryTitle(getEntryTitle(entry) || entry.username, primaryUrl(entry)) ||
                    entry.username;
                  return (
                    <li key={entry.id} data-testid={`list-item-${entry.id}`} className="group">
                      <ListItem
                        selected={entry.id === selectedId}
                        onClick={() => onSelect(entry.id)}
                        trailing={
                          totp ? (
                            <span
                              data-testid={`list-totp-${entry.id}`}
                              title={t("listTotpBadge")}
                              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-vk-sm border border-vk-accent/30 bg-vk-accent-soft"
                            >
                              <Clock size={13} aria-hidden className="text-vk-accent" />
                              <span className="sr-only">{t("listTotpBadge")}</span>
                            </span>
                          ) : undefined
                        }
                      >
                        <span className={`flex min-w-0 items-center gap-2.5 ${blurClass}`}>
                          <SiteAvatar
                            url={primaryUrl(entry)}
                            title={displayTitle}
                            size={32}
                            testId={`site-avatar-${entry.id}`}
                          />
                          <span className="flex min-w-0 flex-col">
                            <span className="block min-w-0 truncate text-sm font-medium">
                              {displayTitle}
                            </span>
                            <span className="block min-w-0 truncate text-xs text-vk-muted">{secondary}</span>
                            {entry.tags && entry.tags.length > 0 ? (
                              <span className="mt-0.5 flex flex-wrap gap-1">
                                {entry.tags.slice(0, 3).map((tag) => {
                                  const color = getTagColor(tag);
                                  return (
                                    <span
                                      key={tag}
                                      data-testid={`list-tag-${tag}`}
                                      className="rounded-vk-sm px-1.5 text-xs font-medium leading-4"
                                      style={{
                                        backgroundColor: color.bg,
                                        color: color.text,
                                        border: `1px solid ${color.border}66`
                                      }}
                                    >
                                      {tag}
                                    </span>
                                  );
                                })}
                                {entry.tags.length > 3 ? (
                                  <span className="text-xs text-vk-muted">
                                    +{entry.tags.length - 3}
                                  </span>
                                ) : null}
                              </span>
                            ) : null}
                          </span>
                        </span>
                      </ListItem>
                    </li>
                  );
                })}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
