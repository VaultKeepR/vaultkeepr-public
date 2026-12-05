/** Display helpers. Every identifier shown leaves its middle out. */

export function redactAddress(address: string): string {
  const value = address.trim();
  if (value.length < 12) return value;
  return `${value.slice(0, 6)}…${value.slice(-4)}`;
}

export function redactCid(cid: string | null | undefined): string {
  if (!cid) return "—";
  if (cid.length <= 14) return cid;
  return `${cid.slice(0, 8)}…${cid.slice(-6)}`;
}

/** "12s ago", "3m ago", "2h ago", then a date. */
export function formatWhen(ms: number | null | undefined, now: number = Date.now()): string {
  if (!ms) return "never";
  const delta = now - ms;
  if (delta < 0) return new Date(ms).toLocaleString("en-US");
  const seconds = Math.round(delta / 1000);
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return new Date(ms).toLocaleString("en-US", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

export function formatDate(ms: number | null | undefined): string {
  if (!ms) return "—";
  return new Date(ms).toLocaleString("en-US", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}