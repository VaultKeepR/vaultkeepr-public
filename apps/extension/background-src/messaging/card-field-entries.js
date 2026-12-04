/**
 * Mapping between the FILL_CARD payload and the field entries sent to the
 * content scripts (top frame and payment iframes).
 *
 * The card overlay sends the "vault" shape: { fullNumber, expiry, cvv,
 * cardholderName, brand }. Older callers used { number, holder, expiryMonth,
 * expiryYear }. Both are accepted here.
 */

/**
 * Split an expiry written "MM/AA" or "MM/YYYY" into its month and year parts.
 * The year keeps the digit count of the source ("28" stays "28", "2028" stays
 * "2028") so both conventions keep working, like the local card fill does.
 */
export function splitExpiry(expiry) {
  if (typeof expiry !== "string") return { month: "", year: "" };
  const parts = expiry.split("/").map((s) => s.trim());
  return { month: parts[0] || "", year: parts[1] || "" };
}

/** First non-empty value among the candidates. */
function firstFilled(...candidates) {
  for (const c of candidates) {
    if (c === undefined || c === null) continue;
    const v = String(c).trim();
    if (v) return v;
  }
  return "";
}

function pushEntry(entries, fieldType, value) {
  if (value === undefined || value === null) return;
  const v = String(value).trim();
  if (!v) return;
  entries.push({ fieldType, fieldName: fieldType, value: v });
}

/**
 * Build the field entries for a card payload.
 *
 * @param {Record<string, unknown>} card
 * @returns {Array<{fieldType: string, fieldName: string, value: string}>}
 */
export function buildCardFieldEntries(card) {
  const entries = [];
  if (!card || typeof card !== "object") return entries;

  pushEntry(entries, "cc-number", firstFilled(card.fullNumber, card.number));
  pushEntry(entries, "cc-name", firstFilled(card.cardholderName, card.holder));

  const expiry = typeof card.expiry === "string" ? card.expiry.trim() : "";
  if (expiry) pushEntry(entries, "cc-exp", expiry);

  const split = splitExpiry(expiry);
  pushEntry(entries, "cc-exp-month", firstFilled(card.expiryMonth, split.month));
  pushEntry(entries, "cc-exp-year", firstFilled(card.expiryYear, split.year));

  pushEntry(entries, "cc-csc", card.cvv);
  pushEntry(entries, "cc-type", card.brand);

  return entries;
}
