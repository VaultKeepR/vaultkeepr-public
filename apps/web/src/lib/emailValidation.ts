/**
 * Validates an email address with a bounded, linear scan.
 *
 * The previous pattern /^[^\s@]+@[^\s@]+\.[^\s@]+$/ was flagged as a
 * polynomial regular expression on unbounded request input. Keep the same
 * acceptance envelope (trimmed, one @, non-empty local/domain, a dot in the
 * domain, no whitespace) while bounding length and avoiding backtracking.
 */
const MAX_EMAIL_LENGTH = 254;

export function isValidEmailAddress(input: unknown): input is string {
  if (typeof input !== "string") return false;
  const value = input.trim();
  if (value.length === 0 || value.length > MAX_EMAIL_LENGTH) return false;

  let atIndex = -1;
  let previousDotInDomain = false;
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x20 || code === 0x7f) return false;
    if (code === 0x40) {
      if (atIndex !== -1) return false;
      atIndex = i;
    }
  }
  if (atIndex <= 0 || atIndex === value.length - 1) return false;

  const domain = value.slice(atIndex + 1);
  if (domain.startsWith(".") || domain.endsWith(".") || domain.includes("..")) return false;
  let dotIndex = -1;
  for (let i = 0; i < domain.length; i += 1) {
    if (domain.charCodeAt(i) === 0x2e) {
      previousDotInDomain = dotIndex === i - 1;
      if (previousDotInDomain) return false;
      dotIndex = i;
    }
  }
  return dotIndex > 0 && dotIndex < domain.length - 1;
}
