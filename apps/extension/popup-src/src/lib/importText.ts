import { importVaultText, type SkippedItem, type VaultEntry } from "@vaultkeepr/core";
import { parseOurExportToEntries } from "./importExport";

export interface ParsedExtensionImport {
  entries: VaultEntry[];
  skipped: SkippedItem[];
  secretKey?: string;
}

export async function parseImportedText(text: string): Promise<ParsedExtensionImport | null> {
  const trimmed = text.trim();
  if (trimmed.startsWith("{")) {
    try {
      const data = JSON.parse(trimmed) as {entries?: unknown;secretKey?: unknown;};
      if (Array.isArray(data.entries)) {
        return {
          entries: parseOurExportToEntries(trimmed),
          skipped: [],
          ...(typeof data.secretKey === "string" ? { secretKey: data.secretKey } : {})
        };
      }
    } catch {}
  }
  try {
    const result = await importVaultText(trimmed);
    return { entries: result.vault.entries, skipped: result.skipped ?? [] };
  } catch (e) {
    if (e instanceof Error && e.message === "UNRECOGNIZED_IMPORT_FORMAT") return null;
    throw e;
  }
}

export function skippedAttachmentsWarning(
skipped: readonly SkippedItem[],
translate: (k: string) => string)
: string | null {
  const count = skipped.filter((item) => item.type === "attachment").length;
  if (count <= 0) return null;
  return translate("vaultContext.importAttachmentsSkipped").replace("{count}", String(count));
}
