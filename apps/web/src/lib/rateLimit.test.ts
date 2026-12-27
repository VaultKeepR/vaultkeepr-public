import { describe, it, expect, afterEach } from "vitest";
import { checkRateLimit, getClientIp } from "./rateLimit";

afterEach(() => {
  delete process.env.TRUSTED_PROXY_IPS;
  delete process.env.RATE_LIMITER_BACKEND;
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
});

function headers(init: Record<string, string>): Headers {
  return new Headers(init);
}

describe("getClientIp", () => {
  it("ignore cf-connecting-ip sans marqueur cf-ray et x-real-ip sans proxy déclaré", () => {
    expect(getClientIp(headers({ "cf-connecting-ip": "198.51.100.7" }))).toBe("unknown");
    expect(getClientIp(headers({ "x-real-ip": "198.51.100.8" }))).toBe("unknown");
  });

  it("accepte cf-connecting-ip avec cf-ray, ou x-real-ip avec TRUSTED_PROXY_IPS", () => {
    expect(getClientIp(headers({ "cf-connecting-ip": "198.51.100.7", "cf-ray": "abc" }))).toBe("198.51.100.7");
    process.env.TRUSTED_PROXY_IPS = "127.0.0.1";
    expect(getClientIp(headers({ "x-real-ip": "198.51.100.8" }))).toBe("198.51.100.8");
  });
});

describe("checkRateLimit", () => {
  it("applique le seau mémoire en l'absence de backend redis", async () => {
    const key = `test-memory-${Date.now()}`;
    expect((await checkRateLimit(key, { max: 1, windowMs: 60_000 })).allowed).toBe(true);
    expect((await checkRateLimit(key, { max: 1, windowMs: 60_000 })).allowed).toBe(false);
  });

  it("échoue fermé quand le backend redis est demandé sans identifiants Upstash", async () => {
    process.env.RATE_LIMITER_BACKEND = "redis";
    const res = await checkRateLimit(`test-redis-${Date.now()}`, { max: 5, windowMs: 60_000 });
    expect(res.allowed).toBe(false);
  });
});
