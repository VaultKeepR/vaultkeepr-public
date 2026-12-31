import { EMAIL_COLORS, EMAIL_FONT_STACK, escapeHtml, renderEmailButton, renderEmailLayout, renderEmailPanel, renderEmailParagraph } from "./emails/theme";

export function buildInviteEmailHtml(inviteLink: string, locale: "fr" | "en"): string {
  const isFr = locale === "fr";
  const heading = isFr ? "Vous avez été désigné(e) comme bénéficiaire" : "You have been designated as a beneficiary";
  const body = isFr
    ? "Quelqu'un vous a désigné(e) comme bénéficiaire de son coffre-fort numérique VaultKeepR. Ce message annonce seulement la désignation : la personne qui vous a désigné(e) détient un lien privé pour vous et vous le remettra. Conservez cet e-mail pour reconnaître l'invitation."
    : "Someone has designated you as a beneficiary of their VaultKeepR digital vault. This message only announces the designation: the person who designated you holds a private link for you and will hand it over. Keep this email so you can recognise the invitation.";
  const info = isFr
    ? "Vous n'avez rien à faire pour le moment. Le lien privé vous sera remis par la personne qui vous a désigné(e), pas par VaultKeepR."
    : "No action needed right now. The private link will be handed to you by the person who designated you, not by VaultKeepR.";

  const infoHtml = `<p class="vk-copy vk-muted" style="margin:0;font-family:${EMAIL_FONT_STACK};font-size:14px;line-height:1.65;color:${EMAIL_COLORS.muted};">${escapeHtml(info)}</p>`;

  const bodyHtml = [
    renderEmailParagraph(escapeHtml(body)),
    renderEmailButton(inviteLink, isFr ? "En savoir plus" : "Learn more"),
    renderEmailPanel(infoHtml),
  ].join("\n");

  return renderEmailLayout({
    locale,
    title: `VaultKeepR — ${isFr ? "Héritage numérique" : "Digital legacy"}`,
    heading,
    preheader: isFr
      ? "Vous avez été désigné(e) comme bénéficiaire d'un héritage numérique VaultKeepR."
      : "You have been designated as a beneficiary of a VaultKeepR digital legacy.",
    eyebrow: isFr ? "Héritage numérique" : "Digital legacy",
    bodyHtml,
  });
}

export function getInviteSubject(locale: "fr" | "en"): string {
  return locale === "fr"
    ? "VaultKeepR — Vous êtes bénéficiaire d'un héritage numérique"
    : "VaultKeepR — You've been designated as a digital legacy beneficiary";
}
