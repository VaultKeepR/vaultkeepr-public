



















import { logger } from "@vaultkeepr/logger";
import type { PhishingResult } from "./phishing-data";
import { showPhishingBlock, hidePhishingBlock } from "./overlays-v2/shims/legacy";
import { escapeHtml } from "./utils";

const LEGACY_OVERLAY_ID = "vk-phishing-warning-overlay";

function buildLegacyOverlay(result: PhishingResult): void {
  if (typeof document === "undefined") return;

  const existing = document.getElementById(LEGACY_OVERLAY_ID);
  if (existing) existing.remove();
  const overlay = document.createElement("div");
  overlay.id = LEGACY_OVERLAY_ID;
  overlay.setAttribute("role", "alertdialog");
  const typeLabel = result.type === "fuzzy" ? "Typosquatting" : "Known phishing";
  const legitimate =
  result.legitimateDomain ?
  ` Did you mean <strong>${escapeHtml(result.legitimateDomain)}</strong>?` :
  "";
  overlay.innerHTML = `
    <div class="vk-phishing-warning-card">
      <div class="vk-phishing-warning-brand">VAULTKEEPR</div>
      <h2>Suspicious site</h2>
      <p>You are on <strong>${escapeHtml(window.location.hostname)}</strong>.${legitimate}</p>
      <span class="vk-phishing-warning-tag">${escapeHtml(typeLabel)}</span>
      <button type="button" data-action="back">Go back</button>
      <button type="button" data-action="continue">Continue anyway</button>
    </div>
  `;
  document.body.appendChild(overlay);
}

function removeLegacyOverlay(): void {
  if (typeof document === "undefined") return;
  const existing = document.getElementById(LEGACY_OVERLAY_ID);
  if (existing) existing.remove();
}

export function showPhishingWarning(
result: PhishingResult,
locale?: string)
: void {



  void locale;
  try {
    showPhishingBlock({
      host: window.location.hostname,
      legitimateDomain: result.legitimateDomain,
      type: result.type === "fuzzy" ? "fuzzy" : "blocklist"
    });
  } catch (e) {
    logger.warn("[phishing-warning] V2 shim failed, falling back to V1 DOM:", e);
  }




  buildLegacyOverlay(result);
}

export function hidePhishingWarning(): void {
  hidePhishingBlock();
  removeLegacyOverlay();
}