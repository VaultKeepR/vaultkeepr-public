



import { describe, it, expect } from "vitest";
import {
  validateManifest,
  validateBundledManifest,
  type ManifestWarning } from
"./manifest-validation";

describe("validateManifest", () => {
  it("returns no errors for a minimal MV3 manifest", () => {
    const m = {
      manifest_version: 3,
      name: "Test",
      version: "1.0",
      content_security_policy: {
        extension_pages:
        "default-src 'self'; object-src 'none'; frame-src 'none'; base-uri 'self'"
      }
    };
    const warnings = validateManifest(m);
    expect(warnings.filter((w) => w.severity === "error")).toEqual([]);
  });

  it("flags manifest_version 2 as an error", () => {
    const warnings = validateManifest({ manifest_version: 2 });
    expect(warnings.find((w) => w.id === "manifest:version")).toBeDefined();
  });

  it("flags dangerous permissions", () => {
    const warnings = validateManifest({
      manifest_version: 3,
      permissions: ["<all_urls>", "debugger"]
    });
    const ids = warnings.map((w) => w.id);
    expect(ids).toContain("permissions:dangerous");
  });

  it("flags missing CSP", () => {
    const warnings = validateManifest({ manifest_version: 3 });
    expect(warnings.find((w) => w.id === "csp:missing")).toBeDefined();
  });

  it("flags CSP without object-src 'none'", () => {
    const warnings = validateManifest({
      manifest_version: 3,
      content_security_policy: {
        extension_pages: "default-src 'self'"
      }
    });
    expect(warnings.find((w) => w.id === "csp:object-src")).toBeDefined();
  });

  it("flags CSP without frame-src 'none'", () => {
    const warnings = validateManifest({
      manifest_version: 3,
      content_security_policy: {
        extension_pages: "object-src 'none'; base-uri 'self'"
      }
    });
    expect(warnings.find((w) => w.id === "csp:frame-src")).toBeDefined();
  });

  it("flags CSP with unsafe-eval", () => {
    const warnings = validateManifest({
      manifest_version: 3,
      content_security_policy: {
        extension_pages:
        "object-src 'none'; frame-src 'none'; script-src 'unsafe-eval' 'self'; base-uri 'self'"
      }
    });
    expect(warnings.find((w) => w.id === "csp:unsafe-eval")).toBeDefined();
  });

  it("flags wildcard web_accessible_resources", () => {
    const warnings = validateManifest({
      manifest_version: 3,
      web_accessible_resources: [{ resources: ["*"], matches: ["<all_urls>"] }]
    });
    expect(warnings.find((w) => w.id === "war:wildcard")).toBeDefined();
  });

  it("flags content_scripts on file://", () => {
    const warnings = validateManifest({
      manifest_version: 3,
      content_scripts: [{ matches: ["file:///*"], js: ["content.js"] }]
    });
    expect(warnings.find((w) => w.id === "content-scripts:dangerous-match")).toBeDefined();
  });

  it("returns info-level for MAIN world content scripts", () => {
    const warnings = validateManifest({
      manifest_version: 3,
      content_scripts: [
      { matches: ["https://*/*"], js: ["x.js"], world: "MAIN" }]

    });
    const info = warnings.find((w) => w.id === "content-scripts:main-world");
    expect(info).toBeDefined();
    expect(info?.severity).toBe("info");
  });
});

describe("validateBundledManifest", () => {
  it("the bundled production manifest has no errors", () => {
    const warnings: ManifestWarning[] = validateBundledManifest();
    const errors = warnings.filter((w) => w.severity === "error");
    expect(errors).toEqual([]);
  });
});