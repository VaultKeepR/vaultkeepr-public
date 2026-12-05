



import { logger } from "@vaultkeepr/logger";
export function sanitizeForChromeMessage<T>(obj: T): T {
  if (obj === null || obj === undefined) return obj;
  const seen = new WeakSet<object>();
  const replacer = (_key: string, value: unknown): unknown => {
    if (typeof value === "bigint") return value.toString();
    if (typeof value === "function" || typeof value === "symbol") return undefined;
    if (value !== null && typeof value === "object") {
      if (seen.has(value)) return undefined;
      seen.add(value);
    }
    return value;
  };
  try {
    return JSON.parse(JSON.stringify(obj, replacer)) as T;
  } catch (e) {
    logger.warn("[VK] sanitizeForChromeMessage failed:", e);
    try {
      const o = obj as Record<string, unknown>;
      const fallback: Record<string, unknown> = {};
      for (const k of ["type", "password", "useCachedPassword", "forceOverwrite", "data", "address", "topic", "txParams", "vault", "hours"]) {
        const v = o[k];
        if (v !== undefined && typeof v === "string") fallback[k] = v;else
        if (v !== undefined && (typeof v === "boolean" || typeof v === "number")) fallback[k] = v;
      }
      return fallback as T;
    } catch (_) {}
    return {} as T;
  }
}