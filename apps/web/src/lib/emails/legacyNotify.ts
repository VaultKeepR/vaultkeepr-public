import { EMAIL_BRAND_NAME, EMAIL_COLORS, EMAIL_FONT_STACK, escapeHtml, renderEmailLayout, renderEmailPanel, renderEmailParagraph, type EmailLocale } from "./theme";

export type LegacyEmailType = "heartbeat_warning" | "heartbeat_critical" | "legacy_activated" | "legacy_revoked" | "claim_ready";

const LINK_NOTICE_EN =
  "The heir link gives access to the vault: only give it to someone you trust. Our server refuses access until the claim is validated, but this is a protection enforced by our server, not a guarantee from encryption: someone who holds the link and obtains the envelope by another channel could decrypt it.";
const LINK_NOTICE_FR =
  "Le lien héritier donne accès au coffre : ne le confiez qu'à une personne de confiance. Notre serveur refuse l'accès tant que la réclamation n'est pas validée, mais c'est une protection assurée par notre serveur, pas une garantie de chiffrement : un détenteur du lien qui obtiendrait l'enveloppe par un autre canal pourrait déchiffrer.";

export function getLegacyNotifySubject(type: LegacyEmailType, locale: string): string {
  const l: EmailLocale = locale === "fr" ? "fr" : "en";
  const subjects: Record<LegacyEmailType, Record<EmailLocale, string>> = {
    heartbeat_warning: {
      en: `${EMAIL_BRAND_NAME} — Heartbeat Reminder`,
      fr: `${EMAIL_BRAND_NAME} — Rappel Heartbeat`,
    },
    heartbeat_critical: {
      en: `${EMAIL_BRAND_NAME} — Legacy Will Trigger Soon`,
      fr: `${EMAIL_BRAND_NAME} — Héritage Imminent`,
    },
    legacy_activated: {
      en: `${EMAIL_BRAND_NAME} — Digital Legacy Activated`,
      fr: `${EMAIL_BRAND_NAME} — Héritage Numérique Activé`,
    },
    legacy_revoked: {
      en: `${EMAIL_BRAND_NAME} — Digital Legacy Revoked`,
      fr: `${EMAIL_BRAND_NAME} — Héritage Numérique Révoqué`,
    },
    claim_ready: {
      en: `${EMAIL_BRAND_NAME} — A Legacy Is Ready to Claim`,
      fr: `${EMAIL_BRAND_NAME} — Un héritage est prêt à être réclamé`,
    },
  };
  return subjects[type][l];
}

function renderDaysCounter(daysHtml: string, label: string, critical: boolean): string {
  const valueColor = critical ? EMAIL_COLORS.warningText : EMAIL_COLORS.accentText;
  const valueClass = critical ? "vk-warning-text" : "vk-accent-text";
  const inner = `<div align="center">
    <div class="${valueClass}" style="font-family:${EMAIL_FONT_STACK};font-size:36px;line-height:1.1;font-weight:800;color:${valueColor};">${daysHtml}</div>
    <div class="vk-muted" style="margin-top:6px;font-family:${EMAIL_FONT_STACK};font-size:12px;line-height:1.5;font-weight:600;letter-spacing:0.1em;text-transform:uppercase;color:${EMAIL_COLORS.muted};">${escapeHtml(label)}</div>
  </div>`;
  return renderEmailPanel(inner, { tone: critical ? "warning" : "panel" });
}

export function buildLegacyNotifyEmailHtml(type: LegacyEmailType, locale: string, daysRemaining?: number | string): string {
  const l: EmailLocale = locale === "fr" ? "fr" : "en";
  const isFr = l === "fr";
  const daysHtml = `<span>${escapeHtml(daysRemaining ?? "?")}</span>`;
  const linkNotice = isFr ? LINK_NOTICE_FR : LINK_NOTICE_EN;

  const titles: Record<LegacyEmailType, Record<EmailLocale, string>> = {
    heartbeat_warning: { en: "Heartbeat Reminder", fr: "Rappel Heartbeat" },
    heartbeat_critical: { en: "Your Legacy Will Trigger Soon", fr: "Votre Héritage Se Déclenchera Bientôt" },
    legacy_activated: { en: "Digital Legacy Activated", fr: "Héritage Numérique Activé" },
    legacy_revoked: { en: "Digital Legacy Revoked", fr: "Héritage Numérique Révoqué" },
    claim_ready: { en: "Legacy Ready to Claim", fr: "Héritage prêt à être réclamé" },
  };

  const blocks: string[] = [];
  let preheader = "";
  let documentTitle = titles[type][l];

  if (type === "heartbeat_warning") {
    preheader = isFr
      ? `Votre heartbeat VaultKeepR n'a pas été mis à jour récemment. Il vous reste environ ${daysRemaining ?? "?"} jours avant le déclenchement de votre héritage.`
      : `Your VaultKeepR heartbeat hasn't been updated recently. You have approximately ${daysRemaining ?? "?"} days remaining before your legacy triggers.`;
    blocks.push(
      renderEmailParagraph(
        isFr
          ? `Votre heartbeat VaultKeepR n'a pas été mis à jour récemment. Il vous reste environ <strong>${daysHtml} jours</strong> avant le déclenchement de votre héritage.`
          : `Your VaultKeepR heartbeat hasn't been updated recently. You have approximately <strong>${daysHtml} days</strong> remaining before your legacy triggers.`
      )
    );
    blocks.push(
      renderEmailParagraph(
        isFr
          ? "Ouvrez simplement VaultKeepR et synchronisez votre coffre pour réinitialiser le timer."
          : "Simply open VaultKeepR and sync your vault to reset the timer."
      )
    );
    blocks.push(renderDaysCounter(daysHtml, isFr ? "jours restants" : "days remaining", false));
  } else if (type === "heartbeat_critical") {
    preheader = isFr
      ? `Critique : votre héritage se déclenchera dans ${daysRemaining ?? "?"} jours.`
      : `Critical: your legacy will trigger in ${daysRemaining ?? "?"} days.`;
    blocks.push(
      renderEmailParagraph(
        isFr
          ? `<strong>Critique :</strong> Votre héritage se déclenchera dans <strong>${daysHtml} jours</strong>. Une fois le délai et la période de grâce écoulés, un bénéficiaire peut réclamer l'héritage avec son compte enregistré ou avec le lien privé remis par le propriétaire ; une fois la réclamation enregistrée on-chain, il ouvre et déchiffre sa part localement dans son navigateur à partir de ce lien privé. ${escapeHtml(LINK_NOTICE_FR)}`
          : `<strong>Critical:</strong> Your legacy will trigger in <strong>${daysHtml} days</strong>. Once the delay and the grace period are over, a beneficiary can claim the legacy with their registered account or with the private link handed over by the owner; once the claim is recorded on-chain, they open and decrypt their part locally in their browser from that private link. ${escapeHtml(LINK_NOTICE_EN)}`
      )
    );
    blocks.push(renderDaysCounter(daysHtml, isFr ? "jours restants" : "days remaining", true));
    blocks.push(
      renderEmailParagraph(
        isFr
          ? "Si vous êtes toujours actif, ouvrez VaultKeepR immédiatement pour envoyer un heartbeat."
          : "If you're still active, open VaultKeepR immediately to send a heartbeat."
      )
    );
  } else if (type === "legacy_activated") {
    preheader = isFr
      ? "Votre héritage numérique est armé."
      : "Your digital legacy is armed.";
    blocks.push(
      renderEmailParagraph(
        isFr
          ? "Votre héritage numérique est armé. Une enveloppe chiffrée est préparée pour chaque bénéficiaire, et vos bénéficiaires sont enregistrés on-chain avec la période d'inactivité que vous avez choisie. Le contrat garde une référence et les délais ; l'enveloppe chiffrée est stockée hors de la blockchain. Une fois cette période et la période de grâce écoulées, un bénéficiaire peut réclamer l'héritage avec son compte enregistré ou avec le lien privé remis par le propriétaire ; une fois la réclamation enregistrée on-chain, il ouvre et déchiffre sa part localement dans son navigateur à partir de ce lien privé."
          : "Your digital legacy is armed. An encrypted envelope is prepared for each beneficiary, and your beneficiaries are registered on Base with the inactivity period you chose. The contract keeps a reference and the delays; the encrypted envelope is stored off the blockchain. When that period and the grace period are over, a beneficiary can claim the legacy with their registered account or with the private link handed over by the owner; once the claim is recorded on-chain, they open and decrypt their part locally in their browser from that private link."
      )
    );
    blocks.push(renderEmailParagraph(escapeHtml(linkNotice)));
    blocks.push(
      renderEmailParagraph(
        isFr
          ? "Tant que vous utilisez VaultKeepR normalement, votre heartbeat se réinitialise automatiquement."
          : "As long as you keep using VaultKeepR normally, your heartbeat resets automatically."
      )
    );
  } else if (type === "legacy_revoked") {
    preheader = isFr
      ? "Votre héritage numérique a été révoqué."
      : "Your digital legacy has been revoked.";
    blocks.push(
      renderEmailParagraph(
        isFr
          ? "Votre héritage numérique a été révoqué. Vos bénéficiaires sont retirés de l'enregistrement on-chain et ne peuvent plus réclamer l'héritage."
          : "Your digital legacy has been revoked. Your beneficiaries are removed from the on-chain record and can no longer claim the legacy."
      )
    );
  } else {
    preheader = isFr
      ? "Vous êtes désigné(e) bénéficiaire d'un héritage numérique VaultKeepR qui est désormais réclamable."
      : "You are a designated beneficiary of a VaultKeepR digital legacy that can now be claimed.";
    blocks.push(
      renderEmailParagraph(
        isFr
          ? "L'héritage numérique VaultKeepR dont vous êtes désigné(e) bénéficiaire est réclamable. Vous pouvez le réclamer avec votre compte enregistré ou avec le lien privé remis par le propriétaire ; une fois la réclamation enregistrée on-chain, vous ouvrez et déchiffrez votre part localement dans votre navigateur à partir de ce lien privé. Le serveur conserve l'enveloppe chiffrée et ne la transmet qu'après vérification de la réclamation on-chain ; il ne reçoit ni votre clé de déchiffrement ni vos secrets."
          : "The VaultKeepR digital legacy you are designated as a beneficiary of can now be claimed. You can claim it with your registered account or with the private link handed over by the owner; once the claim is recorded on-chain, you open and decrypt your part locally in your browser from that private link. The server stores the encrypted envelope and releases it only after checking the on-chain claim; it never receives your decryption key or secrets."
      )
    );
    blocks.push(
      renderEmailParagraph(
        isFr
          ? `Ouvrez le lien privé que la personne qui vous a désigné(e) vous a remis : il permet d'envoyer la réclamation. ${escapeHtml(LINK_NOTICE_FR)} La réclamation est une transaction sur Base ; le relais VaultKeepR peut la sponsoriser lorsqu'elle est éligible, sinon des frais de réseau peuvent rester à la charge du bénéficiaire.`
          : `Open the private link the person who designated you handed over: it lets you send the claim. ${escapeHtml(LINK_NOTICE_EN)} The claim is a transaction on Base; the VaultKeepR relay may sponsor it when eligible, otherwise network fees may remain the beneficiary's responsibility.`
      )
    );
  }

  const privacyNote = isFr
    ? "Cet email ne contient aucune donnée sensible. Vos clés et mots de passe ne sont jamais accessibles par notre serveur."
    : "This email contains no sensitive data. Your keys and passwords are never accessible by our server.";

  return renderEmailLayout({
    locale: l,
    title: `${EMAIL_BRAND_NAME} — ${documentTitle}`,
    heading: titles[type][l],
    preheader,
    eyebrow: isFr ? "Héritage numérique" : "Digital legacy",
    eyebrowTone: type === "heartbeat_critical" ? "warning" : "accent",
    bodyHtml: blocks.join("\n"),
    cardNoteHtml: escapeHtml(privacyNote),
  });
}
