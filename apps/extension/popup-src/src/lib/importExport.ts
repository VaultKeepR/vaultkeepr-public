import type { VaultEntry } from "../types";
import { importBitwardenJson, importCsv } from "@vaultkeepr/core";


export function parseBitwardenToEntries(jsonStr: string): VaultEntry[] {
  return importBitwardenJson(jsonStr).entries;
}


export function parseCsvToEntries(csvStr: string): VaultEntry[] {
  return importCsv(csvStr).entries;
}

export function parseOurExportToEntries(jsonStr: string): VaultEntry[] {
  const data = JSON.parse(jsonStr);
  const list = data.entries;
  if (!Array.isArray(list)) return [];
  return list.map((e: Partial<VaultEntry> & {id?: string;}) => ({
    id: e.id || "import-" + Date.now() + "-" + Math.random().toString(36).slice(2),
    folder: e.folder as VaultEntry["folder"] || "identifiants",
    url: e.url ?? "",
    username: e.username ?? "",
    password: e.password ?? "",
    notes: e.notes,
    notesMasked: !!e.notesMasked,
    totpSecret: e.totpSecret
  }));
}