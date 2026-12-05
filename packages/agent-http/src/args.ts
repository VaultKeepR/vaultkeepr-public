/**
 * Argument parser for the HTTP broker.
 *
 * Split from the command so the whole grammar can be tested without a network
 * call: `parseHttpArgs` returns a plain object, never touches the environment
 * and never carries a secret (the value never enters argv, by design).
 */

export const DEFAULT_HEADER = "authorization";

export interface ParsedHttpArgs {
  /** Entry id whose injected value forges the header. */
  entryId?: string;
  /** Header name to forge (default `authorization`). */
  header: string;
  /** Literal prefix before the value; `undefined` means "pick a default". */
  prefix?: string;
  method?: string;
  url?: string;
  body?: string;
  error?: string;
}

/**
 * Grammar: `<entryId> [--header <nom>] [--prefix <chaîne>] -- <MÉTHODE> <URL> [corps]`.
 * Everything before `--` is the broker's; everything after is the request,
 * passed through verbatim (the body is a single argv element).
 */
export function parseHttpArgs(argv: string[]): ParsedHttpArgs {
  const result: ParsedHttpArgs = { header: DEFAULT_HEADER };
  const request: string[] = [];
  let sawSeparator = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];

    if (arg === "--") {
      sawSeparator = true;
      request.push(...argv.slice(i + 1));
      break;
    }

    if (arg === "--header" || arg.startsWith("--header=")) {
      const value = arg === "--header" ? argv[i + 1] : arg.slice("--header=".length);
      if (typeof value !== "string" || value === "" || value === "--") {
        return { ...result, error: "--header expects a non-empty header name" };
      }
      result.header = value;
      if (arg === "--header") i++;
      continue;
    }

    if (arg === "--prefix" || arg.startsWith("--prefix=")) {
      const value = arg === "--prefix" ? argv[i + 1] : arg.slice("--prefix=".length);
      // An empty prefix is meaningful (`--prefix=`), but a bare `--prefix`
      // followed by the separator would swallow it.
      if (typeof value !== "string" || value === "--") {
        return { ...result, error: "--prefix expects a string (--prefix= for an empty string)" };
      }
      result.prefix = value;
      if (arg === "--prefix") i++;
      continue;
    }

    if (arg.startsWith("-")) {
      return { ...result, error: `option inconnue : ${arg}` };
    }

    if (result.entryId !== undefined) {
      return { ...result, error: `unexpected argument: ${arg}` };
    }
    result.entryId = arg;
  }

  if (!sawSeparator) {
    return { ...result, error: 'missing "--" separator before the request' };
  }
  if (result.entryId === undefined) {
    return { ...result, error: "missing entry id" };
  }
  if (request.length < 2) {
    return { ...result, error: "expected request: -- <METHOD> <URL> [body]" };
  }
  if (request.length > 3) {
    return { ...result, error: "too many arguments after '--'" };
  }

  result.method = request[0];
  result.url = request[1];
  if (request.length === 3) result.body = request[2];
  return result;
}
