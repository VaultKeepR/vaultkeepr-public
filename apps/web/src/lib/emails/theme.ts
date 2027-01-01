export type EmailLocale = "fr" | "en";

export const EMAIL_SITE_URL = "https://vaultkeepr.xyz";
export const EMAIL_LOGO_URL = `${EMAIL_SITE_URL}/logos/vaultkeepr-shield-og.png`;
export const EMAIL_BRAND_NAME = "VaultKeepR";
export const EMAIL_SLOGAN = "Decentralized. Private. Yours.";

export const EMAIL_COLORS = {
  bg: "#080505",
  bgSubtle: "#0f0a0a",
  surface: "#131010",
  surfaceRaised: "#1c1414",
  surfaceAccent: "#241616",
  border: "#2b2020",
  borderStrong: "#3c2a2a",
  text: "#ffffff",
  body: "#e6dcdc",
  muted: "#b5a8a8",
  soft: "#978989",
  accent: "#e55757",
  accentBright: "#f06a6a",
  accentSolid: "#c94545",
  accentForeground: "#ffffff",
  accentText: "#ffb3b3",
  warningBg: "#2b1212",
  warningBorder: "#7a2c2c",
  warningText: "#ffd9d9",
} as const;

export const EMAIL_FONT_STACK =
  "'DM Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
export const EMAIL_MONO_STACK =
  "ui-monospace, 'SF Mono', Menlo, Consolas, 'Liberation Mono', monospace";

export function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function parseEmailLocale(value: unknown): EmailLocale | undefined {
  if (typeof value !== "string") return undefined;
  const normalized = value.trim().toLowerCase();
  if (normalized === "fr" || normalized.startsWith("fr-") || normalized.startsWith("fr_")) {
    return "fr";
  }
  if (normalized === "en" || normalized.startsWith("en-") || normalized.startsWith("en_")) {
    return "en";
  }
  return undefined;
}

export function normalizeEmailLocale(value: unknown, fallback: EmailLocale = "en"): EmailLocale {
  return parseEmailLocale(value) ?? fallback;
}

export function localeFromAcceptLanguage(
  header: string | null | undefined,
  fallback: EmailLocale = "en"
): EmailLocale {
  if (!header) return fallback;
  const entries = header
    .split(",")
    .map((part) => {
      const [rawTag, ...params] = part.trim().split(";");
      let quality = 1;
      for (const param of params) {
        const match = param.trim().match(/^q=([0-9.]+)$/i);
        if (match) quality = Number(match[1]);
      }
      return { tag: rawTag.trim().toLowerCase(), quality };
    })
    .filter((entry) => entry.tag && Number.isFinite(entry.quality) && entry.quality > 0)
    .sort((a, b) => b.quality - a.quality);

  for (const { tag } of entries) {
    if (tag === "fr" || tag.startsWith("fr-")) return "fr";
    if (tag === "en" || tag.startsWith("en-")) return "en";
  }
  return fallback;
}

export function resolveEmailLocale(
  explicit: unknown,
  acceptLanguage: string | null | undefined,
  fallback: EmailLocale = "en"
): EmailLocale {
  return parseEmailLocale(explicit) ?? localeFromAcceptLanguage(acceptLanguage, fallback);
}

export function renderEmailEyebrow(text: string, tone: "accent" | "warning" = "accent"): string {
  const dot = tone === "warning" ? EMAIL_COLORS.warningText : EMAIL_COLORS.accent;
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 14px;">
    <tr><td class="vk-eyebrow" style="font-family:${EMAIL_FONT_STACK};font-size:12px;line-height:16px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:${EMAIL_COLORS.accent};">
      <span style="display:inline-block;width:7px;height:7px;border-radius:999px;background-color:${dot};vertical-align:middle;margin-right:8px;"></span>${escapeHtml(text)}
    </td></tr>
  </table>`;
}

export function renderEmailParagraph(html: string, options?: { muted?: boolean; marginBottom?: string }): string {
  const color = options?.muted ? EMAIL_COLORS.muted : EMAIL_COLORS.body;
  return `<p class="vk-copy${options?.muted ? " vk-muted" : ""}" style="margin:0 0 ${options?.marginBottom ?? "18px"};font-family:${EMAIL_FONT_STACK};font-size:16px;line-height:1.65;color:${color};">${html}</p>`;
}

export function renderEmailButton(href: string, label: string, marginBottom = "26px"): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" class="vk-btn-table" style="margin:0 0 ${marginBottom};">
    <tr>
      <td class="vk-btn-cell" align="center" bgcolor="${EMAIL_COLORS.accentSolid}" style="border-radius:12px;background-color:${EMAIL_COLORS.accentSolid};">
        <a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer" class="vk-btn" style="display:inline-block;padding:15px 28px;font-family:${EMAIL_FONT_STACK};font-size:16px;line-height:20px;font-weight:700;color:${EMAIL_COLORS.accentForeground};text-decoration:none;border-radius:12px;">${escapeHtml(label)}</a>
      </td>
    </tr>
  </table>`;
}

export function renderEmailPanel(
  innerHtml: string,
  options?: { tone?: "panel" | "accent" | "warning"; marginBottom?: string }
): string {
  const tone = options?.tone ?? "panel";
  const bg = tone === "warning" ? EMAIL_COLORS.warningBg : tone === "accent" ? EMAIL_COLORS.surfaceAccent : EMAIL_COLORS.surfaceRaised;
  const border = tone === "warning" ? EMAIL_COLORS.warningBorder : tone === "accent" ? "#4a2626" : EMAIL_COLORS.border;
  const frameClassName =
    tone === "warning"
      ? "vk-panel-frame vk-warning-frame"
      : tone === "accent"
        ? "vk-panel-frame vk-panel-accent-frame"
        : "vk-panel-frame";
  const className = tone === "warning" ? "vk-warning" : tone === "accent" ? "vk-panel vk-panel-accent" : "vk-panel";
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="${frameClassName}" bgcolor="${border}" style="margin:0 0 ${options?.marginBottom ?? "22px"};background-color:${border};border-radius:14px;">
    <tr>
      <td style="padding:1px;border-radius:13px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="${className}" bgcolor="${bg}" style="width:100%;background-color:${bg};border-radius:13px;">
          <tr><td class="vk-panel-cell" style="padding:18px 20px;">${innerHtml}</td></tr>
        </table>
      </td>
    </tr>
  </table>`;
}

export function renderEmailDivider(margin = "24px 0"): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:${margin};">
    <tr><td height="1" style="height:1px;line-height:1px;font-size:1px;background-color:${EMAIL_COLORS.border};">&nbsp;</td></tr>
  </table>`;
}

export interface EmailLayoutOptions {
  locale: EmailLocale;
  title: string;
  heading: string;
  preheader: string;
  eyebrow?: string;
  eyebrowTone?: "accent" | "warning";
  bodyHtml: string;
  cardNoteHtml?: string;
  footerHtml?: string;
}

export function renderEmailLayout(options: EmailLayoutOptions): string {
  const { locale, title, heading, preheader, eyebrow, eyebrowTone, bodyHtml, cardNoteHtml, footerHtml } = options;
  const filler = "&#847;&nbsp;".repeat(24);

  return `<!DOCTYPE html>
<html lang="${locale}" xmlns="http://www.w3.org/1999/xhtml">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="x-apple-disable-message-reformatting">
  <meta name="format-detection" content="telephone=no,address=no,email=no,date=no">
  <meta name="color-scheme" content="light dark">
  <meta name="supported-color-schemes" content="light dark">
  <title>${escapeHtml(title)}</title>
  <style type="text/css">
    :root { color-scheme: light dark; supported-color-schemes: light dark; }
    html, body { margin:0 !important; padding:0 !important; width:100% !important; }
    body { -webkit-text-size-adjust:100%; -ms-text-size-adjust:100%; }
    table { border-collapse:collapse; mso-table-lspace:0pt; mso-table-rspace:0pt; }
    img { border:0; height:auto; line-height:100%; outline:none; text-decoration:none; -ms-interpolation-mode:bicubic; }
    a { color:${EMAIL_COLORS.accent}; }
    @media screen and (max-width: 620px) {
      .vk-outer { padding:20px 10px !important; }
      .vk-card { padding:30px 22px 26px !important; }
      .vk-card-frame { border-radius:16px !important; }
      .vk-card-panel { border-radius:15px !important; }
      .vk-header { padding:0 0 20px !important; }
      .vk-h1 { font-size:24px !important; line-height:1.25 !important; }
      .vk-copy { font-size:16px !important; line-height:1.65 !important; }
      .vk-btn-table { width:100% !important; }
      .vk-btn-cell { width:100% !important; }
      .vk-btn { display:block !important; width:100% !important; box-sizing:border-box !important; text-align:center !important; padding:15px 18px !important; }
      .vk-code { font-size:30px !important; letter-spacing:6px !important; }
      .vk-license-key { font-size:17px !important; letter-spacing:0.5px !important; }
      .vk-panel-cell { padding:16px !important; }
      .vk-footer { padding:20px 6px 0 !important; }
    }
    @media (prefers-color-scheme: dark) {
      body, .vk-body, .vk-outer { background-color:${EMAIL_COLORS.bg} !important; color:${EMAIL_COLORS.body} !important; }
      .vk-card-frame { background-color:${EMAIL_COLORS.border} !important; }
      .vk-card-panel { background-color:${EMAIL_COLORS.surface} !important; }
      .vk-heading { color:${EMAIL_COLORS.text} !important; }
      .vk-copy { color:${EMAIL_COLORS.body} !important; }
      .vk-muted { color:${EMAIL_COLORS.muted} !important; }
      .vk-soft { color:${EMAIL_COLORS.soft} !important; }
      .vk-accent-text { color:${EMAIL_COLORS.accent} !important; }
      .vk-panel-frame { background-color:${EMAIL_COLORS.border} !important; }
      .vk-panel { background-color:${EMAIL_COLORS.surfaceRaised} !important; }
      .vk-panel-accent-frame { background-color:#4a2626 !important; }
      .vk-panel-accent { background-color:${EMAIL_COLORS.surfaceAccent} !important; }
      .vk-warning-frame { background-color:${EMAIL_COLORS.warningBorder} !important; }
      .vk-warning { background-color:${EMAIL_COLORS.warningBg} !important; }
      .vk-warning-text { color:${EMAIL_COLORS.warningText} !important; }
      .vk-btn-cell, .vk-btn { background-color:${EMAIL_COLORS.accentSolid} !important; color:${EMAIL_COLORS.accentForeground} !important; }
      .vk-link { color:${EMAIL_COLORS.accent} !important; }
    }
    [data-ogsc] body, [data-ogsb] body, [data-ogsc] .vk-outer, [data-ogsb] .vk-outer { background-color:${EMAIL_COLORS.bg} !important; color:${EMAIL_COLORS.body} !important; }
    [data-ogsc] .vk-card-frame, [data-ogsb] .vk-card-frame { background-color:${EMAIL_COLORS.border} !important; }
    [data-ogsc] .vk-card-panel, [data-ogsb] .vk-card-panel { background-color:${EMAIL_COLORS.surface} !important; }
    [data-ogsc] .vk-heading, [data-ogsb] .vk-heading { color:${EMAIL_COLORS.text} !important; }
    [data-ogsc] .vk-copy, [data-ogsb] .vk-copy { color:${EMAIL_COLORS.body} !important; }
    [data-ogsc] .vk-muted, [data-ogsb] .vk-muted { color:${EMAIL_COLORS.muted} !important; }
    [data-ogsc] .vk-soft, [data-ogsb] .vk-soft { color:${EMAIL_COLORS.soft} !important; }
    [data-ogsc] .vk-accent-text, [data-ogsb] .vk-accent-text { color:${EMAIL_COLORS.accent} !important; }
    [data-ogsc] .vk-panel-frame, [data-ogsb] .vk-panel-frame { background-color:${EMAIL_COLORS.border} !important; }
    [data-ogsc] .vk-panel, [data-ogsb] .vk-panel { background-color:${EMAIL_COLORS.surfaceRaised} !important; }
    [data-ogsc] .vk-panel-accent-frame, [data-ogsb] .vk-panel-accent-frame { background-color:#4a2626 !important; }
    [data-ogsc] .vk-panel-accent, [data-ogsb] .vk-panel-accent { background-color:${EMAIL_COLORS.surfaceAccent} !important; }
    [data-ogsc] .vk-warning-frame, [data-ogsb] .vk-warning-frame { background-color:${EMAIL_COLORS.warningBorder} !important; }
    [data-ogsc] .vk-warning, [data-ogsb] .vk-warning { background-color:${EMAIL_COLORS.warningBg} !important; }
    [data-ogsc] .vk-warning-text, [data-ogsb] .vk-warning-text { color:${EMAIL_COLORS.warningText} !important; }
    [data-ogsc] .vk-btn, [data-ogsb] .vk-btn, [data-ogsc] .vk-btn-cell, [data-ogsb] .vk-btn-cell { background-color:${EMAIL_COLORS.accentSolid} !important; color:${EMAIL_COLORS.accentForeground} !important; }
    [data-ogsc] .vk-link, [data-ogsb] .vk-link { color:${EMAIL_COLORS.accent} !important; }
  </style>
</head>
<body class="vk-body" bgcolor="${EMAIL_COLORS.bg}" style="margin:0;padding:0;background-color:${EMAIL_COLORS.bg};color:${EMAIL_COLORS.body};font-family:${EMAIL_FONT_STACK};">
  <div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;color:${EMAIL_COLORS.bg};">${escapeHtml(preheader)}${filler}</div>
  <center role="presentation" style="width:100%;background-color:${EMAIL_COLORS.bg};">
    <table role="presentation" class="vk-outer" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${EMAIL_COLORS.bg}" style="width:100%;background-color:${EMAIL_COLORS.bg};">
      <tr>
        <td align="center" class="vk-outer" style="padding:36px 16px 28px;">
          <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;">
            <tr>
              <td class="vk-header" align="center" style="padding:0 0 26px;">
                <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center">
                  <tr>
                    <td style="padding:0 10px 0 0;vertical-align:middle;">
                      <img src="${EMAIL_LOGO_URL}" width="40" height="40" alt="${EMAIL_BRAND_NAME}" style="display:block;width:40px;height:40px;border-radius:11px;border:0;">
                    </td>
                    <td style="vertical-align:middle;">
                      <span class="vk-heading" style="font-family:${EMAIL_FONT_STACK};font-size:19px;line-height:24px;font-weight:700;letter-spacing:-0.02em;color:${EMAIL_COLORS.text};">${EMAIL_BRAND_NAME}</span>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td class="vk-card-frame" bgcolor="${EMAIL_COLORS.border}" style="padding:1px;background-color:${EMAIL_COLORS.border};border-radius:18px;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="vk-card-panel" bgcolor="${EMAIL_COLORS.surface}" style="width:100%;background-color:${EMAIL_COLORS.surface};border-radius:17px;">
                  <tr>
                    <td class="vk-card" style="padding:38px 38px 34px;">
                      ${eyebrow ? renderEmailEyebrow(eyebrow, eyebrowTone) : ""}
                      <h1 class="vk-heading vk-h1" style="margin:0 0 20px;font-family:${EMAIL_FONT_STACK};font-size:26px;line-height:1.25;font-weight:700;letter-spacing:-0.02em;color:${EMAIL_COLORS.text};">${escapeHtml(heading)}</h1>
                      ${bodyHtml}
                      ${cardNoteHtml ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:28px 0 0;"><tr><td style="border-top:1px solid ${EMAIL_COLORS.border};padding:18px 0 0;"><div class="vk-muted" style="font-family:${EMAIL_FONT_STACK};font-size:13px;line-height:1.6;color:${EMAIL_COLORS.muted};">${cardNoteHtml}</div></td></tr></table>` : ""}
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td class="vk-footer" align="center" style="padding:24px 8px 0;">
                ${footerHtml ? `<div class="vk-soft" style="margin:0 0 10px;font-family:${EMAIL_FONT_STACK};font-size:12px;line-height:1.6;color:${EMAIL_COLORS.soft};">${footerHtml}</div>` : ""}
                <p class="vk-muted" style="margin:0 0 4px;font-family:${EMAIL_FONT_STACK};font-size:12px;line-height:1.6;color:${EMAIL_COLORS.muted};">${EMAIL_BRAND_NAME} — ${EMAIL_SLOGAN}</p>
                <p class="vk-soft" style="margin:0;font-family:${EMAIL_FONT_STACK};font-size:12px;line-height:1.6;color:${EMAIL_COLORS.soft};"><a class="vk-link" href="${EMAIL_SITE_URL}" target="_blank" rel="noopener noreferrer" style="color:${EMAIL_COLORS.accent};text-decoration:underline;">vaultkeepr.xyz</a></p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </center>
</body>
</html>`;
}
