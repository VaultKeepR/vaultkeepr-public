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

export function buildClaimEmailHtml(claimLink: string, locale: "fr" | "en"): string {
  const isFr = locale === "fr";
  const body = isFr
    ? "L'héritage numérique dont vous êtes bénéficiaire est réclamable. Ouvrez le lien privé ci-dessous : il envoie la réclamation ; une fois la réclamation validée, notre serveur vous laisse ouvrir et déchiffrer la part qui vous est destinée. Selon le mode de désignation, des frais réseau peuvent rester à la charge du bénéficiaire."
    : "The digital legacy you are a beneficiary of is claimable. Open the private link below: it sends the claim; once the claim is validated, our server lets you open and decrypt the part set aside for you. Depending on how the beneficiary is designated, network fees may remain the beneficiary's responsibility.";
  const warning = isFr
    ? "La période de grâce est limitée. Réclamez l'enregistrement on-chain dès que possible."
    : "The grace period is limited. Claim the on-chain record as soon as possible.";

  const warningHtml = `<p class="vk-warning-text" style="margin:0;font-family:${EMAIL_FONT_STACK};font-size:14px;line-height:1.65;color:${EMAIL_COLORS.warningText};">${escapeHtml(warning)}</p>`;

  const bodyHtml = [
    renderEmailParagraph(escapeHtml(body)),
    renderEmailButton(claimLink, isFr ? "Réclamer l'héritage" : "Claim the legacy"),
    renderEmailPanel(warningHtml, { tone: "warning" }),
  ].join("\n");

  return renderEmailLayout({
    locale,
    title: `VaultKeepR — ${isFr ? "Héritage réclamable on-chain" : "Legacy claimable on chain"}`,
    heading: isFr ? "Héritage réclamable on-chain" : "Legacy claimable on chain",
    preheader: isFr ? "Un héritage numérique est réclamable." : "A digital legacy is claimable.",
    eyebrow: isFr ? "Héritage numérique" : "Digital legacy",
    eyebrowTone: "warning",
    bodyHtml,
  });
}

export function getInviteSubject(locale: "fr" | "en"): string {
  return locale === "fr"
    ? "VaultKeepR — Vous êtes bénéficiaire d'un héritage numérique"
    : "VaultKeepR — You've been designated as a digital legacy beneficiary";
}

export function getClaimSubject(locale: "fr" | "en"): string {
  return locale === "fr"
    ? "VaultKeepR — Héritage numérique, réclamable on-chain"
    : "VaultKeepR — Digital legacy, claimable on chain";
}
