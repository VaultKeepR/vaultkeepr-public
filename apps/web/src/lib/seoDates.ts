/**
 * Single source for the freshness dates shown to readers as "Facts checked on".
 * JSON-LD must expose the same value as dateModified: AI systems and Google
 * filter by recency, and a visible date that is invisible to the parser is a
 * lost signal. Update once here, not per page.
 */
export const COMPARISON_FACTS_CHECKED = "2026-10-07";
export const GUIDE_PUBLISHED = "2026-09-15";
export const GUIDE_UPDATED = "2026-10-07";
export const PRICING_UPDATED = "2026-10-07";
