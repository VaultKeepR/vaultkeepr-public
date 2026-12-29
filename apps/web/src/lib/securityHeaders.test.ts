import { describe, expect, it } from "vitest";
import {
  buildCsp,
  CONTENT_SIGNAL,
  createCspNonce,
  DOCUMENT_CORP,
  VAULT_PERMISSIONS_POLICY
} from "./securityHeaders";

describe("securityHeaders", () => {
  it("creates a URL-safe base64 nonce with 128 bits of entropy", () => {
    const first = createCspNonce();
    const second = createCspNonce();
    expect(first).not.toBe(second);
    expect(first).toMatch(/^[A-Za-z0-9+/]{22}==$/);
    expect(atob(first)).toHaveLength(16);
  });

  it("builds the production CSP without unsafe-inline scripts or unsafe-eval", () => {
    const csp = buildCsp("test-nonce", false);
    const directives = new Map(
      csp.split(";").map((part) => {
        const [name, ...sources] = part.trim().split(/\s+/);
        return [name, sources];
      })
    );

    expect(directives.get("default-src")).toEqual(["'self'"]);
    expect(directives.get("script-src")).toEqual([
      "'self'",
      "'nonce-test-nonce'",
      "'wasm-unsafe-eval'"
    ]);
    expect(directives.get("script-src")).not.toContain("'unsafe-inline'");
    expect(directives.get("script-src")).not.toContain("'unsafe-eval'");
    expect(directives.get("object-src")).toEqual(["'none'"]);
    expect(directives.get("frame-ancestors")).toEqual(["'none'"]);
    expect(directives.get("base-uri")).toEqual(["'self'"]);
    expect(directives.get("form-action")).toEqual(["'self'"]);
    expect(csp).toContain("style-src 'self' 'unsafe-inline' https://fonts.googleapis.com");
    expect(csp).toContain("connect-src 'self' https: wss: blob:");
  });

  it("allows unsafe-eval only for the development server", () => {
    const devCsp = buildCsp("dev-nonce", true);
    expect(devCsp).toContain(
      "script-src 'self' 'nonce-dev-nonce' 'unsafe-eval'"
    );
    expect(devCsp).not.toContain("'unsafe-inline' 'unsafe-eval'");
  });

  it("keeps the document security constants aligned with the Observatory expectations", () => {
    expect(DOCUMENT_CORP).toBe("same-site");
    expect(VAULT_PERMISSIONS_POLICY).toContain("publickey-credentials-get=(self)");
    expect(CONTENT_SIGNAL).toBe("search=yes,ai-train=yes,ai-input=yes,use=reference");
  });
});
