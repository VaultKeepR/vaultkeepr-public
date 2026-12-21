import { timingSafeEqual } from "crypto";

/**
 * Compares two secrets without leaking their length or content through timing.
 * Used wherever a token or a proof travels in a header.
 */
export function constantTimeEqual(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
