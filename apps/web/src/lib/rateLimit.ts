


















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

const buckets = new Map<string, TokenBucket>();


const CLEANUP_INTERVAL = 5 * 60 * 1000;
let lastCleanup = Date.now();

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






export function checkRateLimit(
identifier: string,
options: RateLimitOptions)
: {allowed: true;} | {allowed: false;retryAfterMs: number;} {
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












const TRUSTED_PROXY_IPS: Set<string> = (() => {
  const raw = process.env.TRUSTED_PROXY_IPS || "";
  if (!raw.trim()) return new Set<string>();
  return new Set(raw.split(",").map((s) => s.trim()).filter(Boolean));
})();

export function getClientIp(headers: Headers): string {

  const cf = headers.get("cf-connecting-ip");
  if (cf) return cf.trim();


  const realIp = headers.get("x-real-ip");
  if (realIp) return realIp.trim();



  if (TRUSTED_PROXY_IPS.size > 0) {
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