export interface SeedData {
  walletName?: string;
  appPassword?: string;
}

export function parseSeedNotes(notes?: string | null): SeedData {
  if (!notes) return {};
  try {
    const parsed = JSON.parse(notes);
    if (typeof parsed === "object" && parsed !== null) {
      return {
        walletName: parsed.walletName || undefined,
        appPassword: parsed.appPassword || undefined
      };
    }
    return {};
  } catch (e) {
    return { walletName: notes };
  }
}