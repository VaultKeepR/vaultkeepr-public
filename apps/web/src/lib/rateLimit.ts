/**
 * Rate limiter applicatif.
 * - Backend "redis" : compteurs partagés via l'API REST Upstash (UPSTASH_REDIS_REST_URL/TOKEN).
 *   Échec fermé (refus) si la configuration ou le service manque, pour ne pas ouvrir la route.
 * - Sinon : repli mémoire, mono-processus uniquement (avertissement en production).
 */
const CLEANUP_INTERVAL = 5 * 60 * 1000;
let lastCleanup = Date.now();

if (typeof process !== "undefined" && process.env.NODE_ENV === "production") {
  if (process.env.RATE_LIMITER_BACKEND !== "redis") {
    console.warn(
      "[rateLimit] Using in-memory rate limiter (single-process only). " +
      "Set RATE_LIMITER_BACKEND=redis for multi-instance deployments."
    );
  }
}

interface TokenBucket {
  tokens: number;
  lastRefill: number;
}

interface RateLimitOptions {
  max: number;
  windowMs: number;
}

export type RateLimitResult =
  | { allowed: true }
  | { allowed: false; retryAfterMs: number };

const buckets = new Map<string, TokenBucket>();

function cleanup(windowMs: number): void {
  const now = Date.now();
  if (now - lastCleanup < CLEANUP_INTERVAL) return;
  lastCleanup = now;
  for (const [key, bucket] of buckets) {
    if (now - bucket.lastRefill > windowMs * 2) {
      buckets.delete(key);
    }
  }
}

function checkRateLimitMemory(identifier: string, options: RateLimitOptions): RateLimitResult {
  const { max, windowMs } = options;
  const now = Date.now();
  cleanup(windowMs);

  let bucket = buckets.get(identifier);
  if (!bucket) {
    bucket = { tokens: max - 1, lastRefill: now };
    buckets.set(identifier, bucket);
    return { allowed: true };
  }

  const elapsed = now - bucket.lastRefill;
  const refill = Math.floor(elapsed / windowMs * max);
  if (refill > 0) {
    bucket.tokens = Math.min(max, bucket.tokens + refill);
    bucket.lastRefill = now;
  }

  if (bucket.tokens > 0) {
    bucket.tokens--;
    return { allowed: true };
  }

  const msPerToken = windowMs / max;
  const retryAfterMs = Math.ceil(msPerToken - elapsed % msPerToken);
  return { allowed: false, retryAfterMs };
}

const REDIS_FIXED_WINDOW_SCRIPT = `
local current = redis.call("INCR", KEYS[1])
if current == 1 then
  redis.call("PEXPIRE", KEYS[1], ARGV[2])
end
if current > tonumber(ARGV[1]) then
  local ttl = redis.call("PTTL", KEYS[1])
  if ttl < 1 then ttl = tonumber(ARGV[2]) end
  return {0, ttl}
end
return {1, 0}
`;

async function checkRateLimitRedis(identifier: string, options: RateLimitOptions): Promise<RateLimitResult> {
  const baseUrl = (process.env.UPSTASH_REDIS_REST_URL || "").replace(/\/$/, "");
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || "";
  if (!baseUrl || !token) {
    console.error("[rateLimit] RATE_LIMITER_BACKEND=redis but Upstash REST credentials are missing");
    return { allowed: false, retryAfterMs: 5000 };
  }
  try {
    const response = await fetch(`${baseUrl}/`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify([
        "EVAL",
        REDIS_FIXED_WINDOW_SCRIPT,
        "1",
        `vk:rl:${identifier}`,
        String(options.max),
        String(options.windowMs),
      ]),
      cache: "no-store",
    });
    if (!response.ok) throw new Error(`Upstash HTTP ${response.status}`);
    const payload = (await response.json()) as { result?: [number, number] };
    const result = payload.result;
    if (!Array.isArray(result) || result.length < 2) throw new Error("Upstash invalid response");
    if (Number(result[0]) === 1) return { allowed: true };
    return { allowed: false, retryAfterMs: Math.max(1, Number(result[1]) || 1000) };
  } catch (error) {
    console.error("[rateLimit] Upstash backend error, failing closed:", error instanceof Error ? error.message : error);
    return { allowed: false, retryAfterMs: 5000 };
  }
}

export async function checkRateLimit(
  identifier: string,
  options: RateLimitOptions
): Promise<RateLimitResult> {
  if (process.env.RATE_LIMITER_BACKEND === "redis") {
    return checkRateLimitRedis(identifier, options);
  }
  return checkRateLimitMemory(identifier, options);
}

function trustedProxyIps(): Set<string> {
  const raw = process.env.TRUSTED_PROXY_IPS || "";
  if (!raw.trim()) return new Set<string>();
  return new Set(raw.split(",").map((s) => s.trim()).filter(Boolean));
}

/**
 * Derrière Cloudflare, cf-connecting-ip n'est accepté qu'avec le marqueur cf-ray.
 * Pour un proxy local (Nginx), TRUSTED_PROXY_IPS doit être configuré et x-real-ip / x-forwarded-for sont lus.
 * Sans ces marqueurs, aucune adresse header n'est crue.
 */
export function getClientIp(headers: Headers): string {
  const cf = headers.get("cf-connecting-ip");
  const cfRay = headers.get("cf-ray");
  if (cf && cfRay) return cf.trim();

  if (trustedProxyIps().size > 0) {
    const realIp = headers.get("x-real-ip");
    if (realIp) return realIp.trim();
    const xfwd = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
    if (xfwd) return xfwd;
  }

  return "unknown";
}

export function rateLimitResponse(retryAfterMs: number, _route?: string): Response {
  return new Response(
    JSON.stringify({ error: "Too many requests. Please try again later." }),
    {
      status: 429,
      headers: {
        "Content-Type": "application/json",
        "Retry-After": String(Math.ceil(retryAfterMs / 1000))
      }
    }
  );
}
