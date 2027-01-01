import {
  createEmptyVault,
  importVaultText,
  type SkippedItem,
  type Vault,
  type VaultEntry } from
"@vaultkeepr/core";

export interface ParsedImportText {
  vault: Vault;
  skipped: SkippedItem[];
  secretKey?: string;
}

export async function parseImportText(
text: string,
translate: (k: string) => string)
: Promise<ParsedImportText> {
  const trimmedText = text.trim();
  if (trimmedText.startsWith("{")) {
    try {
      const data = JSON.parse(trimmedText) as {entries?: VaultEntry[];secretKey?: unknown;};
      if (Array.isArray(data.entries) && data.entries.length > 0) {
        const base = createEmptyVault();
        const entries: VaultEntry[] = data.entries.map((e) => ({
          ...e,
          id:
          e.id ||
          `import-${Date.now()}-${Math.random().toString(36).slice(2)}`,
          url: e.url ?? "",
          username: e.username ?? "",
          password: e.password ?? ""
        }));
        return {
          vault: { ...base, entries },
          skipped: [],
          ...(typeof data.secretKey === "string" ? { secretKey: data.secretKey } : {})
        };
      }
    } catch {}
  }
  try {
    const result = await importVaultText(trimmedText);
    return { vault: result.vault, skipped: result.skipped ?? [] };
  } catch (e) {
    if (e instanceof Error && e.message === "UNRECOGNIZED_IMPORT_FORMAT") {
      throw new Error(translate("walletConnect.formatUnknown"));
    }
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
