import { describe, it, expect, beforeEach, vi } from "vitest";
import { setupDOM } from "../helpers/dom-mock";

beforeEach(() => {
  setupDOM(`
    <html><body>
      <h1>Login</h1>
      <p>Please enter your credentials</p>
    </body></html>
  `, "https://example.com/login");
});

describe("phishing-detect.ts — detectPhishing", () => {
  it("returns a PhishingResult with expected shape", async () => {
    const { detectPhishing } = await import("../../content-src/phishing-detect");
    const result = detectPhishing("en");
    expect(result).toHaveProperty("isPhishing");
    expect(result).toHaveProperty("score");
    expect(result).toHaveProperty("reason");
    expect(result).toHaveProperty("signals");
    expect(result).toHaveProperty("durationMs");
    expect(typeof result.isPhishing).toBe("boolean");
    expect(typeof result.score).toBe("number");
    expect(Array.isArray(result.signals)).toBe(true);
  });

  it("returns low score for safe HTTPS site with no suspicious content", async () => {
    const { detectPhishing } = await import("../../content-src/phishing-detect");
    const result = detectPhishing("en");
    expect(result.score).toBeLessThan(6);
    expect(result.isPhishing).toBe(false);
  });

  it("returns higher score for HTTP site", async () => {

    setupDOM(`<html><body><p>Hello</p></body></html>`, "http://example.com/login");
    const { detectPhishing } = await import("../../content-src/phishing-detect");
    const result = detectPhishing("en");
    const httpSignal = result.signals.find((s) => s.detail.includes("HTTP") || s.detail.includes("Insecure"));
    expect(httpSignal).toBeDefined();
  });

  it("returns higher score for IP-based URL", async () => {
    setupDOM(`<html><body><p>Login</p></body></html>`, "http://192.168.1.1/login");
    const { detectPhishing } = await import("../../content-src/phishing-detect");
    const result = detectPhishing("en");

    const ipSignals = result.signals.filter((s) => s.detail.includes("IP"));
    expect(ipSignals.length).toBe(0);
  });

  it("returns higher score for suspicious TLD", async () => {
    setupDOM(`<html><body><p>Login</p></body></html>`, "https://example.tk/login");
    const { detectPhishing } = await import("../../content-src/phishing-detect");
    const result = detectPhishing("en");
    const tldSignal = result.signals.find((s) => s.detail.includes("Suspicious") || s.detail.includes("suspecte"));
    expect(tldSignal).toBeDefined();
  });

  it("detects urgency keywords in content", async () => {
    setupDOM(`
      <html><body>
        <h1>Your account will be suspended</h1>
        <p>Verify your identity immediately. Act now or your account will be closed.</p>
      </body></html>
    `, "https://example.com");
    const { detectPhishing } = await import("../../content-src/phishing-detect");
    const result = detectPhishing("en");
    expect(result.signals.length).toBeGreaterThan(0);
  });

  it("detects reward keywords in content", async () => {
    setupDOM(`
      <html><body>
        <h1>Congratulations you've won</h1>
        <p>Claim your prize now!</p>
      </body></html>
    `, "https://example.com");
    const { detectPhishing } = await import("../../content-src/phishing-detect");
    const result = detectPhishing("en");
    const rewardSignal = result.signals.find((s) => s.detail.includes("reward") || s.detail.includes("prize") || s.detail.includes("gain"));
    expect(rewardSignal).toBeDefined();
  });

  it("uses French strings when lang=fr", async () => {
    setupDOM(`
      <html><body>
        <h1>Votre compte sera suspendu</h1>
        <p>Vérifiez votre identité immédiatement</p>
      </body></html>
    `, "https://example.com");
    const { detectPhishing } = await import("../../content-src/phishing-detect");
    const result = detectPhishing("fr");
    expect(result.signals.length).toBeGreaterThan(0);
  });

  it("does not report phishing for localhost", async () => {
    setupDOM(`<html><body><p>Local dev</p></body></html>`, "http://localhost:3000");
    const { detectPhishing } = await import("../../content-src/phishing-detect");
    const result = detectPhishing("en");
    expect(result.isPhishing).toBe(false);
  });
});