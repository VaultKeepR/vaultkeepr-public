/**
 * Drops the trailing slashes of a base URL. A loop, not `/\/+$/`: the regular
 * expression is the shape CodeQL reports as a polynomial run on library input
 * (js/polynomial-redos), and the loop is linear by construction.
 */
export function stripTrailingSlashes(value: string): string {
  let end = value.length;
  while (end > 0 && value[end - 1] === "/") end--;
  return value.slice(0, end);
}
