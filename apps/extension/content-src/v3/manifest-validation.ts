























import bundledChrome from "../../manifest.json";

export interface ManifestWarning {

  id: string;

  message: string;

  severity: "error" | "warning" | "info";
}

interface ChromeManifest {
  manifest_version?: number;
  name?: string;
  version?: string;
  permissions?: string[];
  host_permissions?: string[];
  content_security_policy?: {
    extension_pages?: string;
    sandbox?: string;
  };
  content_scripts?: Array<{
    matches?: string[];
    js?: string[];
    run_at?: string;
    all_frames?: boolean;
    match_about_blank?: boolean;
    world?: "ISOLATED" | "MAIN";
  }>;
  web_accessible_resources?: Array<{
    resources?: string[];
    matches?: string[];
  }>;
  background?: {service_worker?: string;scripts?: string[];};
  action?: Record<string, unknown>;
  icons?: Record<string, string>;
  browser_specific_settings?: Record<string, unknown>;
  [key: string]: unknown;
}

const DANGEROUS_PERMISSIONS = [
"<all_urls>",
"debugger",
"desktopCapture",
"pageCapture",
"proxy",
"vpnProvider",
"enterprise.platformKeys"];






export function validateManifest(manifest: unknown): ManifestWarning[] {
  const warnings: ManifestWarning[] = [];
  if (!manifest || typeof manifest !== "object") {
    return [{ id: "manifest:not-object", message: "manifest is not an object", severity: "error" }];
  }
  const m = manifest as ChromeManifest;

  if (m.manifest_version !== 3) {
    warnings.push({
      id: "manifest:version",
      message: `manifest_version is ${m.manifest_version}, expected 3`,
      severity: "error"
    });
  }

  for (const p of m.permissions ?? []) {
    if (DANGEROUS_PERMISSIONS.includes(p)) {
      warnings.push({
        id: "permissions:dangerous",
        message: `permissions includes dangerous entry: ${p}`,
        severity: "warning"
      });
    }
  }

  for (const p of m.host_permissions ?? []) {
    if (DANGEROUS_PERMISSIONS.includes(p)) {
      warnings.push({
        id: "host_permissions:dangerous",
        message: `host_permissions includes dangerous entry: ${p}`,
        severity: "warning"
      });
    }
  }

  const csp = m.content_security_policy?.extension_pages;
  if (!csp) {
    warnings.push({
      id: "csp:missing",
      message: "content_security_policy.extension_pages is missing",
      severity: "error"
    });
  } else {
    if (!csp.includes("object-src 'none'") && !csp.includes("object-src 'none';")) {
      warnings.push({
        id: "csp:object-src",
        message: "CSP should set object-src 'none'",
        severity: "warning"
      });
    }
    if (!csp.includes("frame-src 'none'") && !csp.includes("frame-src 'none';")) {
      warnings.push({
        id: "csp:frame-src",
        message: "CSP should set frame-src 'none'",
        severity: "warning"
      });
    }
    if (csp.includes("script-src 'unsafe-eval'")) {
      warnings.push({
        id: "csp:unsafe-eval",
        message: "CSP script-src should not include 'unsafe-eval'",
        severity: "error"
      });
    }
    if (!csp.includes("base-uri 'self'") && !csp.includes("base-uri 'self';")) {
      warnings.push({
        id: "csp:base-uri",
        message: "CSP should set base-uri 'self'",
        severity: "warning"
      });
    }
  }

  for (const war of m.web_accessible_resources ?? []) {
    for (const r of war.resources ?? []) {
      if (r === "*" || r === "**") {
        warnings.push({
          id: "war:wildcard",
          message: `web_accessible_resources includes wildcard: ${r}`,
          severity: "warning"
        });
      }
    }
  }

  for (const cs of m.content_scripts ?? []) {
    for (const match of cs.matches ?? []) {
      if (match.startsWith("file://") || match === "<all_urls>") {
        warnings.push({
          id: "content-scripts:dangerous-match",
          message: `content_scripts has dangerous match: ${match}`,
          severity: "warning"
        });
      }
    }
    if (cs.world === "MAIN") {


      warnings.push({
        id: "content-scripts:main-world",
        message: "content_scripts has a MAIN world script (WebAuthn bridge)",
        severity: "info"
      });
    }
  }
  return warnings;
}





export function validateBundledManifest(): ManifestWarning[] {
  return validateManifest(bundledChrome);
}






export function logManifestWarnings(warnings: ManifestWarning[]): void {
  if (warnings.length === 0) return;
  if (typeof console === "undefined") return;
  for (const w of warnings) {
    const fn =
    w.severity === "error" ? console.error : w.severity === "warning" ? console.warn : console.info;
    fn(`[VaultKeepR] manifest validation: [${w.severity}] ${w.id}: ${w.message}`);
  }
}