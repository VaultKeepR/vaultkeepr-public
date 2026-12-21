import { useEffect, useRef, useState } from "react";
import { ENTRY_GROUP_IDS, type VaultEntry } from "@vaultkeepr/core";
import { getEntryTitle } from "./entryLabel";
import { groupFromEntry } from "./formHelpers";
import { totpTick } from "./useTOTP";

export const FAVORITES_GROUP_ID = "favoris";

export type ListSortMode = "recent" | "az" | "za";

export function sortEntries(entries: VaultEntry[], mode: ListSortMode): VaultEntry[] {
  const sorted = [...entries];
  if (mode === "recent") {
    sorted.sort((a, b) => (b.modifiedAt ?? 0) - (a.modifiedAt ?? 0));
  } else {
    const dir = mode === "az" ? 1 : -1;
    sorted.sort(
      (a, b) =>
        dir *
        getEntryTitle(a).localeCompare(getEntryTitle(b), undefined, { sensitivity: "base", numeric: true })
    );
  }
  return sorted;
}

export interface EntryGroupSection {
  groupId: string;
  entries: VaultEntry[];
}

export interface TOTPDisplay {
  code: string;
  remaining: number;
}

export function groupEntries(entries: VaultEntry[]): EntryGroupSection[] {
  const favorites: VaultEntry[] = [];
  const grouped = new Map<string, VaultEntry[]>();
  for (const id of ENTRY_GROUP_IDS) grouped.set(id, []);
  for (const entry of entries) {
    if (entry.favorite) {
      favorites.push(entry);
      continue;
    }
    grouped.get(groupFromEntry(entry))!.push(entry);
  }
  const sections: EntryGroupSection[] = [];
  if (favorites.length > 0) sections.push({ groupId: FAVORITES_GROUP_ID, entries: favorites });
  for (const id of ENTRY_GROUP_IDS) {
    const list = grouped.get(id)!;
    if (list.length > 0) sections.push({ groupId: id, entries: list });
  }
  return sections;
}

export function listTotpsDirty(prev: Map<string, TOTPDisplay>, next: Map<string, TOTPDisplay>): boolean {
  if (prev.size !== next.size) return true;
  for (const [id, nextValue] of next) {
    const prevValue = prev.get(id);
    if (!prevValue) return true;
    if (prevValue.code !== nextValue.code || prevValue.remaining !== nextValue.remaining) return true;
  }
  return false;
}

function computeTotps(entries: VaultEntry[], nowSeconds: number): Map<string, TOTPDisplay> {
  const map = new Map<string, TOTPDisplay>();
  for (const entry of entries) {
    if (!entry.totpSecret) continue;
    const tick = totpTick(entry.totpSecret, entry.totpAlgorithm, nowSeconds);
    if (tick.code) map.set(entry.id, { code: tick.code, remaining: tick.remaining });
  }
  return map;
}

function totpSignature(entries: VaultEntry[]): string {
  return entries.map((e) => `${e.id}:${e.totpSecret ?? ""}:${e.totpAlgorithm ?? ""}`).join("|");
}

export function useTOTPList(entries: VaultEntry[]): Map<string, TOTPDisplay> {
  const [totps, setTotps] = useState<Map<string, TOTPDisplay>>(() =>
    computeTotps(entries, Math.floor(Date.now() / 1000))
  );
  const entriesRef = useRef(entries);
  entriesRef.current = entries;
  const signature = totpSignature(entries);
  useEffect(() => {
    const refresh = () => {
      const next = computeTotps(entriesRef.current, Math.floor(Date.now() / 1000));
      setTotps((prev) => (listTotpsDirty(prev, next) ? next : prev));
    };
    refresh();
    const interval = setInterval(refresh, 1000);
    return () => clearInterval(interval);
  }, [signature]);
  return totps;
}
