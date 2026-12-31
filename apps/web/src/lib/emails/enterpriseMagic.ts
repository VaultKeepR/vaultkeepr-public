import { EMAIL_COLORS, EMAIL_FONT_STACK, EMAIL_MONO_STACK, escapeHtml, renderEmailButton, renderEmailLayout, renderEmailPanel, renderEmailParagraph, type EmailLocale } from "./theme";

export type MagicLinkKind = "console" | "admin";

export interface MagicLinkEmailContent {
  subject: string;
  heading: string;
  body: string;
  cta: string;
  footer: string;
  label: string;
  fallbackHelp: string;
  rights: string;
}

export function getMagicLinkContent(kind: MagicLinkKind, locale: EmailLocale): MagicLinkEmailContent {
  const isFr = locale === "fr";
  if (kind === "admin") {
    if (isFr) {
      return {
        subject: "VaultKeepR Platform — lien de connexion opérateur",
        heading: "Connexion opérateur plateforme",
        body:
          "Vous avez demandé l'accès au dashboard opérateur VaultKeepR (L0). " +
          "Ce lien est valable 10 minutes et ne peut être utilisé qu'une seule fois. " +
          "Si vous n'avez pas initié cette demande, ignorez cet email.",
        cta: "Accéder au dashboard",
        footer:
          "VaultKeepR Platform — Accès réservé aux opérateurs autorisés. " +
          "Ce lien de connexion à usage unique est personnel : ne le partagez pas. " +
          "Aucun mot de passe ni clé de coffre n'est inclus dans cet e-mail.",
        label: "Platform Operator",
        fallbackHelp: "Si le bouton ne fonctionne pas, copiez et collez ce lien dans votre navigateur :",
        rights: "Tous droits réservés.",
      };
    }
    return {
      subject: "VaultKeepR Platform — operator sign-in link",
      heading: "Platform operator sign-in",
      body:
        "You requested access to the VaultKeepR platform operator dashboard (L0). " +
        "This link is valid for 10 minutes and can be used only once. " +
        "If you did not initiate this request, ignore this email.",
      cta: "Open the dashboard",
      footer:
        "VaultKeepR Platform — Access restricted to authorized operators. " +
        "This single-use sign-in link is personal: do not share it. " +
        "No vault password or key is included in this email.",
      label: "Platform Operator",
      fallbackHelp: "If the button does not work, copy and paste this link into your browser:",
      rights: "All rights reserved.",
    };
  }

  if (isFr) {
    return {
      subject: "VaultKeepR Console — votre lien de connexion",
      heading: "Lien de connexion",
      body:
        "Cliquez sur le bouton ci-dessous pour accéder au dashboard admin IT de votre organisation. " +
        "Ce lien est valable 10 minutes et ne peut être utilisé qu'une seule fois. " +
        "Si vous n'êtes pas à l'origine de cette demande, ignorez cet email.",
      cta: "Se connecter",
      footer:
        "VaultKeepR Console — Dashboard admin IT. " +
        "Ce lien de connexion à usage unique est personnel : ne le partagez pas. " +
        "Aucun mot de passe ni clé de coffre n'est inclus dans cet e-mail.",
      label: "Console Admin",
      fallbackHelp: "Si le bouton ne fonctionne pas, copiez et collez ce lien dans votre navigateur :",
      rights: "Tous droits réservés.",
    };
  }
  return {
    subject: "VaultKeepR Console — your sign-in link",
    heading: "Sign-in link",
    body:
      "Click the button below to access your organization's IT admin dashboard. " +
      "This link is valid for 10 minutes and can be used only once. " +
      "If you did not request this, ignore this email.",
    cta: "Sign in",
    footer:
      "VaultKeepR Console — IT admin dashboard. " +
      "This single-use sign-in link is personal: do not share it. " +
      "No vault password or key is included in this email.",
    label: "Console Admin",
    fallbackHelp: "If the button does not work, copy and paste this link into your browser:",
    rights: "All rights reserved.",
  };
}

export function getMagicLinkSubject(kind: MagicLinkKind, locale: EmailLocale): string {
  return getMagicLinkContent(kind, locale).subject;
}

export function buildMagicLinkEmailHtml(input: { kind: MagicLinkKind; locale: EmailLocale; link: string; year?: number }): string {
  const { kind, locale, link, year = new Date().getFullYear() } = input;
  const content = getMagicLinkContent(kind, locale);
  const fallbackPanel = renderEmailPanel(
    `<p class="vk-muted" style="margin:0 0 8px;font-family:${EMAIL_FONT_STACK};font-size:13px;line-height:1.6;color:${EMAIL_COLORS.muted};">${escapeHtml(content.fallbackHelp)}</p>
     <p style="margin:0;font-family:${EMAIL_MONO_STACK};font-size:12px;line-height:1.6;color:${EMAIL_COLORS.body};word-break:break-all;"><a class="vk-link" href="${escapeHtml(link)}" style="color:${EMAIL_COLORS.accent};text-decoration:underline;">${escapeHtml(link)}</a></p>`,
    { marginBottom: "0" }
  );

  const bodyHtml = [
    renderEmailParagraph(escapeHtml(content.body)),
    renderEmailButton(link, content.cta),
    fallbackPanel,
  ].join("\n");

  return renderEmailLayout({
    locale,
    title: `VaultKeepR — ${content.heading}`,
    heading: content.heading,
    preheader: content.heading,
    eyebrow: content.label,
    bodyHtml,
    footerHtml: `${escapeHtml(content.footer)}<br>© ${year} VaultKeepR. ${escapeHtml(content.rights)}`,
  });
}

export function buildMagicLinkText(input: { kind: MagicLinkKind; locale: EmailLocale; link: string; year?: number }): string {
  const { kind, locale, link, year = new Date().getFullYear() } = input;
  const content = getMagicLinkContent(kind, locale);
  return `VaultKeepR\n\n${content.heading}\n\n${content.body}\n\n${content.cta} :\n${link}\n\n${content.footer}\n© ${year} VaultKeepR. ${content.rights}\n`;
}
