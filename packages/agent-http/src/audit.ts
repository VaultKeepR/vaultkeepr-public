import { appendFile, chmod } from "node:fs/promises";

/**
 * One broker journal line. Same JSONL file as the CLI (`access.log`, mode 600),
 * a distinct `kind` so the two line shapes stay distinguishable. It records the
 * entry, the method and the endpoint — never a value, never request headers.
 */
export interface HttpAccessLogLine {
  ts: number;
  kind: "http";
  entryId: string;
  method: string;
  /** Origin + path only: query and fragment are dropped (they can carry data). */
  url: string;
  /** Present only when the broker refused the URL before sending anything. */
  refused?: true;
}

/**
 * Reduces a URL to `origin + pathname`. Query strings and fragments can carry
 * parameters, so they are never journaled.
 */
export function redactedUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    return `${parsed.origin}${parsed.pathname}`;
  } catch {
    return "";
  }
}

/** Appends one JSONL line to the local access journal. Never a value. */
export async function appendHttpAccessLog(
  logPath: string,
  line: HttpAccessLogLine
): Promise<void> {
  await appendFile(logPath, `${JSON.stringify(line)}\n`, {
    encoding: "utf8",
    mode: 0o600
  });
  await chmod(logPath, 0o600);
}
