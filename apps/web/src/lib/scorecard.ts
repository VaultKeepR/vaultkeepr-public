export const SCORECARD_REVALIDATE_SECONDS = 3600;
export const SCORECARD_API =
  "https://api.securityscorecards.dev/projects/github.com/VaultKeepR/vaultkeepr-public";

export interface ScorecardSnapshot {
  score: number;
  date: string;
}

/** Validate the live API payload; anything partial is treated as unavailable. */
export function parseScorecardSnapshot(payload: unknown): ScorecardSnapshot | null {
  if (!payload || typeof payload !== "object") return null;
  const { score, date } = payload as Record<string, unknown>;
  if (
    typeof score !== "number" ||
    !Number.isFinite(score) ||
    score < 0 ||
    score > 10 ||
    typeof date !== "string" ||
    Number.isNaN(Date.parse(date))
  ) {
    return null;
  }
  return { score, date };
}

/** Server-side fetch; Next's Data Cache revalidates hourly. Failure renders no score. */
export async function fetchScorecardSnapshot(): Promise<ScorecardSnapshot | null> {
  try {
    const response = await fetch(SCORECARD_API, {
      headers: { Accept: "application/json" },
      next: { revalidate: SCORECARD_REVALIDATE_SECONDS },
    });
    if (!response.ok) return null;
    return parseScorecardSnapshot(await response.json());
  } catch {
    return null;
  }
}
