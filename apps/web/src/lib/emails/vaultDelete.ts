import { EMAIL_COLORS, EMAIL_FONT_STACK, EMAIL_MONO_STACK, escapeHtml, renderEmailLayout, renderEmailPanel, renderEmailParagraph, type EmailLocale } from "./theme";

export function getVaultDeleteSubject(locale: EmailLocale): string {
  return locale === "fr"
    ? "VaultKeepR — Code de vérification"
    : "VaultKeepR — Verification code";
}

export interface VaultDeleteEmailInput {
  locale: EmailLocale;
  code: string;
  accountAddress: string;
}

export function buildVaultDeleteOtpEmailHtml(input: VaultDeleteEmailInput): string {
  const { locale, code, accountAddress } = input;
  const isFr = locale === "fr";
  const shortAddress = accountAddress.length > 10
    ? `${accountAddress.slice(0, 6)}…${accountAddress.slice(-4)}`
    : accountAddress;

  const codeBox = `<div align="center">
    <p class="vk-muted" style="margin:0 0 12px;font-family:${EMAIL_FONT_STACK};font-size:14px;line-height:1.5;color:${EMAIL_COLORS.muted};">${escapeHtml(isFr ? "Votre code de vérification :" : "Your verification code:")}</p>
    <div class="vk-code" style="font-family:${EMAIL_MONO_STACK};font-size:36px;line-height:1.2;font-weight:800;letter-spacing:8px;color:${EMAIL_COLORS.accentText};word-break:break-all;">${escapeHtml(code)}</div>
    <p class="vk-muted" style="margin:12px 0 0;font-family:${EMAIL_FONT_STACK};font-size:13px;line-height:1.5;color:${EMAIL_COLORS.muted};">${escapeHtml(isFr ? "Valide pendant 10 minutes" : "Valid for 10 minutes")}</p>
  </div>`;

  const bodyHtml = [
    renderEmailPanel(codeBox, { tone: "warning" }),
    renderEmailParagraph(
      isFr
        ? "Si vous n'avez pas demandé cela, ignorez cet e-mail."
        : "If you did not request this, ignore this email.",
      { muted: true, marginBottom: "0" }
    ),
  ].join("\n");

  return renderEmailLayout({
    locale,
    title: getVaultDeleteSubject(locale),
    heading: isFr ? "Demande de suppression de données" : "Data deletion request",
    preheader: isFr
      ? "Votre code de vérification pour la demande de suppression de données."
      : "Your verification code for the data deletion request.",
    eyebrow: isFr ? "Sécurité" : "Security",
    eyebrowTone: "warning",
    bodyHtml,
    footerHtml: `${escapeHtml(isFr ? "Compte : " : "Account: ")}<span style="font-family:${EMAIL_MONO_STACK};">${escapeHtml(shortAddress)}</span>`,
  });
}
