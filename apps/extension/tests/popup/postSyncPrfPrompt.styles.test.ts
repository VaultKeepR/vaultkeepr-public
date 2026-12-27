import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const EXT_ROOT = resolve(import.meta.dirname, "../..");
const POPUP_SRC = resolve(EXT_ROOT, "popup-src/src");

function read(rel: string): string {
  return readFileSync(resolve(EXT_ROOT, rel), "utf-8");
}

function ruleBody(css: string, selector: string): string {
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const bodies: string[] = [];
  for (const match of clean.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selectors = match[1].split(",").map((part) => part.trim());
    if (selectors.some((part) => part === selector)) bodies.push(match[2]);
  }
  return bodies.join("\n");
}

describe("post-import passkey prompt styling", () => {
  const component = read("popup-src/src/components/PostSyncPrfPrompt.tsx");
  const indexCss = read("popup-src/src/index.css");
  const main = read("popup-src/src/main.tsx");

  it("ships the popup stylesheet with every class used by the prompt", () => {
    expect(main).toContain('import "./index.css";');
    const used = [...new Set(component.match(/vk-prf-prompt-[a-z0-9-]+/g) ?? [])];
    expect(used.length).toBeGreaterThanOrEqual(14);
    const missing = used.filter((cls) => !new RegExp(`\\.${cls}(?![a-z0-9-])`).test(indexCss));
    expect(missing).toEqual([]);
  });

  it("defines a fixed, dimmed, centered modal instead of native inline controls", () => {
    const overlay = ruleBody(indexCss, ".vk-prf-prompt-overlay");
    expect(overlay).toContain("position: fixed");
    expect(overlay).toContain("inset: 0");
    expect(overlay).toContain("display: flex");
    expect(overlay).toContain("align-items: center");
    expect(overlay).toContain("justify-content: center");
    expect(overlay).toContain("background: rgba(0, 0, 0, 0.72)");
    expect(overlay).toMatch(/z-index:\s*9990/);

    const card = ruleBody(indexCss, ".vk-prf-prompt-card");
    expect(card).toContain("max-width: 348px");
    expect(card).toContain("max-height: calc(100vh - 32px)");
    expect(card).toContain("padding: 22px 20px 20px");
    expect(card).toContain("background: var(--vk-surface)");
    expect(card).toContain("border-radius: var(--vk-radius)");
  });

  it("styles the icon, title, body and all prompt states (busy, error, warning, skip confirmation)", () => {
    expect(ruleBody(indexCss, ".vk-prf-prompt-icon")).toContain("margin: 0 auto 2px");
    expect(ruleBody(indexCss, ".vk-prf-prompt-title")).toContain("text-align: center");
    expect(ruleBody(indexCss, ".vk-prf-prompt-body")).toContain("text-align: center");
    expect(ruleBody(indexCss, ".vk-prf-prompt-warning")).toContain("background:");
    expect(ruleBody(indexCss, ".vk-prf-prompt-error")).toContain("background:");
    expect(ruleBody(indexCss, ".vk-prf-prompt-confirm-panel")).toContain("border-radius: 12px");
    expect(ruleBody(indexCss, ".vk-prf-prompt-confirm-actions")).toContain("display: flex");

    const primary = ruleBody(indexCss, ".vk-prf-prompt-btn-primary");
    expect(primary).toContain("background: var(--vk-accent-solid");
    expect(primary).toContain("color: #fff");
    expect(primary).toContain("min-height: 42px");
    expect(ruleBody(indexCss, ".vk-prf-prompt-btn-primary:disabled")).toContain("opacity: 0.62");

    const skip = ruleBody(indexCss, ".vk-prf-prompt-btn-skip-first");
    expect(skip).toContain("background: transparent");
    expect(skip).toContain("color: var(--vk-text-muted)");
    expect(component).toContain('role="alert"');
    expect(component).toContain("aria-busy={busy}");
  });
});
