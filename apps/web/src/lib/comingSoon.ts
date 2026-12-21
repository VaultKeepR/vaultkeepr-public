function envTruthy(raw: string | undefined): boolean {
  if (raw == null || raw === "") return false;
  const s = raw.trim().toLowerCase();
  return s === "1" || s === "true" || s === "yes";
}


export const COMING_SOON_DEFAULT_DURATION_MS = 30 * 24 * 60 * 60 * 1000;

export const COMING_SOON_DEADLINE_STORAGE_KEY = "vaultkeeper_coming_soon_until";






export function isComingSoonEnabled(): boolean {
  if (envTruthy(process.env.NEXT_PUBLIC_COMING_SOON)) return true;
  if (typeof window === "undefined" && envTruthy(process.env.COMING_SOON)) return true;
  return false;
}





export function getComingSoonDeadlineFromEnvMs(): number | null {
  const raw = process.env.NEXT_PUBLIC_COMING_SOON_UNTIL?.trim();
  if (!raw) return null;
  const ms = Date.parse(raw);
  if (Number.isNaN(ms)) return null;
  return ms;
}






export function resolveComingSoonDeadlineMs(): number {
  const fromEnv = getComingSoonDeadlineFromEnvMs();
  if (fromEnv != null) return fromEnv;

  if (typeof window === "undefined") {
    return Date.now() + COMING_SOON_DEFAULT_DURATION_MS;
  }

  try {
    const stored = localStorage.getItem(COMING_SOON_DEADLINE_STORAGE_KEY);
    if (stored != null && stored !== "") {
      const ms = parseInt(stored, 10);
      if (!Number.isNaN(ms)) return ms;
    }
  } catch {

  }

  const deadline = Date.now() + COMING_SOON_DEFAULT_DURATION_MS;
  try {
    localStorage.setItem(COMING_SOON_DEADLINE_STORAGE_KEY, String(deadline));
  } catch {

  }
  return deadline;
}