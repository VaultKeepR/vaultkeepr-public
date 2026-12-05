/**
 * Output redaction for values that must never reach the model.
 *
 * The MCP server never decrypts a mandate, so it does not know the values it
 * injects: it passes them through the CLI and never sees them (see
 * `runner.ts`). `redactValues` therefore takes the values from its caller and
 * is used with an explicit list, which makes it testable and reusable, but in
 * the normal server path the list is empty.
 *
 * Consequence, stated in the README and in every `run` result: if an allowed
 * program writes a secret to its own stdout or stderr, that text reaches the
 * MCP output. Redaction cannot prevent it, because the server does not hold
 * the value. Truncation bounds how much can leak; it does not remove the risk.
 */

export const REDACTED = "[redacted]";

/**
 * Replaces each occurrence of every non-empty value with `[redacted]`.
 * Longest values first, so a value that contains another one is replaced
 * whole. Values are compared as plain substrings: no regex, no escaping
 * surprise.
 */
export function redactValues(
  text: string,
  values: readonly string[]
): string {
  if (text === "" || values.length === 0) return text;
  const ordered = [...new Set(values)]
    .filter((value) => value.length > 0)
    .sort((a, b) => b.length - a.length);
  let result = text;
  for (const value of ordered) {
    result = result.split(value).join(REDACTED);
  }
  return result;
}
