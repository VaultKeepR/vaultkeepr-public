import { EMAIL_COLORS, EMAIL_FONT_STACK, EMAIL_MONO_STACK, escapeHtml, renderEmailLayout, renderEmailPanel, renderEmailParagraph, type EmailLocale } from "./theme";

export function licenseTierLabel(tier: string): string {
  return tier === "cloud_pro" ? "Cloud Pro" : tier.charAt(0).toUpperCase() + tier.slice(1);
}

export function getLicenseEmailSubject(locale: EmailLocale, tier: string = "premium"): string {
  const displayTier = licenseTierLabel(tier);
  return locale === "fr"
    ? `VaultKeepR ${displayTier} — Votre clé de licence`
    : `VaultKeepR ${displayTier} — Your license key`;
}

export function formatLicenseDate(premiumUntil: string, locale: EmailLocale): string {
  const date = new Date(premiumUntil.length === 10 ? `${premiumUntil}T00:00:00Z` : premiumUntil);
  if (Number.isNaN(date.getTime())) return premiumUntil;
  return new Intl.DateTimeFormat(locale === "fr" ? "fr-FR" : "en-US", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

export interface LicenseEmailInput {
  locale: EmailLocale;
  licenseKey: string;
  premiumUntil: string;
  tier?: string;
}

export function buildLicenseEmailHtml(input: LicenseEmailInput): string {
  const { locale, licenseKey, premiumUntil, tier = "premium" } = input;
  const isFr = locale === "fr";
  const displayTier = licenseTierLabel(tier);
  const formattedDate = escapeHtml(formatLicenseDate(premiumUntil, locale));

  const keyLabel = isFr ? "Clé de licence" : "License key";
  const keyBox = `<div align="center">
    <p class="vk-muted" style="margin:0 0 10px;font-family:${EMAIL_FONT_STACK};font-size:12px;line-height:1.4;font-weight:600;letter-spacing:0.1em;text-transform:uppercase;color:${EMAIL_COLORS.muted};">${escapeHtml(keyLabel)}</p>
    <div class="vk-license-key" style="font-family:${EMAIL_MONO_STACK};font-size:20px;line-height:1.5;font-weight:700;letter-spacing:1.5px;color:${EMAIL_COLORS.accentText};word-break:break-all;">${escapeHtml(licenseKey)}</div>
  </div>`;

  const validity = isFr
    ? `Valide jusqu'au <strong>${formattedDate}</strong>`
    : `Valid until <strong>${formattedDate}</strong>`;
  const validityBox = `<p class="vk-copy" style="margin:0;font-family:${EMAIL_FONT_STACK};font-size:14px;line-height:1.6;text-align:center;color:${EMAIL_COLORS.body};">${validity}</p>`;

  const activationTitle = isFr ? "Comment activer" : "How to activate";
  const activationLines = isFr
    ? [
        "Extension : Paramètres › Premium › collez la clé puis « Activer la clé »",
        "Web : ouvrez votre coffre avec la même adresse de compte que dans l’extension",
        "Mobile : abonnez-vous dans l’application (App Store / Google Play), ou transférez la licence par appairage QR depuis l’extension",
      ]
    : [
        "Extension: Settings › Premium › paste the key, then “Activate key”",
        "Web: open your vault with the same account address you used in the extension",
        "Mobile: subscribe in the app (App Store / Google Play), or transfer the licence through QR pairing from the extension",
      ];

  const activationHtml = `<div style="margin:0;">
    <p class="vk-copy" style="margin:0 0 8px;font-family:${EMAIL_FONT_STACK};font-size:14px;line-height:1.6;font-weight:700;color:${EMAIL_COLORS.text};">${escapeHtml(activationTitle)}</p>
    ${activationLines
      .map(
        (line) =>
          `<p class="vk-copy" style="margin:0 0 4px;font-family:${EMAIL_FONT_STACK};font-size:14px;line-height:1.65;color:${EMAIL_COLORS.body};">${escapeHtml(line)}</p>`
      )
      .join("\n")}
  </div>`;

  const bodyHtml = [
    renderEmailParagraph(
      isFr
        ? `Votre licence <strong>${escapeHtml(displayTier)}</strong> est active.`
        : `Your <strong>${escapeHtml(displayTier)}</strong> license is active.`
    ),
    renderEmailPanel(keyBox, { tone: "accent" }),
    renderEmailPanel(validityBox),
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:24px 0 20px;"><tr><td height="1" style="height:1px;line-height:1px;font-size:1px;background-color:${EMAIL_COLORS.border};">&nbsp;</td></tr></table>`,
    activationHtml,
  ].join("\n");

  const heading = isFr ? "Merci pour votre achat !" : "Thank you for your purchase!";

  return renderEmailLayout({
    locale,
    title: `VaultKeepR ${displayTier}`,
    heading,
    preheader: isFr
      ? `Votre licence ${displayTier} est active. Votre clé de licence se trouve dans cet e-mail.`
      : `Your ${displayTier} license is active. Your license key is inside this email.`,
    eyebrow: "Premium",
    bodyHtml,
  });
}
