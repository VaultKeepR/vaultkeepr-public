












import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";
import { isAddress } from "viem";
import nodemailer from "nodemailer";

const APP_NAME = "VaultKeepR";
const CRON_SECRET = process.env.LEGACY_CRON_SECRET || process.env.CRON_SECRET;
const MAIL_DOMAIN = process.env.MAIL_DOMAIN || "vaultkeepr.xyz";
const SMTP_HOST = process.env.SMTP_HOST || "127.0.0.1";
const SMTP_PORT = parseInt(process.env.SMTP_PORT || "25", 10);
const SMTP_USER = process.env.SMTP_USER || "";
const SMTP_PASS = process.env.SMTP_PASS || "";

type LegacyEmailType = "heartbeat_warning" | "heartbeat_critical" | "legacy_activated" | "legacy_revoked" | "claim_ready";
const LEGACY_EMAIL_TYPES: readonly LegacyEmailType[] = [
  "heartbeat_warning",
  "heartbeat_critical",
  "legacy_activated",
  "legacy_revoked",
  "claim_ready"
];

function isLegacyEmailType(value: unknown): value is LegacyEmailType {
  return typeof value === "string" && (LEGACY_EMAIL_TYPES as readonly string[]).includes(value);
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatDaysRemaining(value: unknown): string {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return "?";
  return escapeHtml(String(Math.trunc(value)));
}

const LINK_NOTICE_EN =
  "The heir link gives access to the vault: only give it to someone you trust. Our server refuses access until the claim is validated, but this is a protection enforced by our server, not a guarantee from encryption: someone who holds the link and obtains the envelope by another channel could decrypt it.";
const LINK_NOTICE_FR =
  "Le lien héritier donne accès au coffre : ne le confiez qu'à une personne de confiance. Notre serveur refuse l'accès tant que la réclamation n'est pas validée, mais c'est une protection assurée par notre serveur, pas une garantie de chiffrement : un détenteur du lien qui obtiendrait l'enveloppe par un autre canal pourrait déchiffrer.";

interface LegacyNotificationBody {
  ownerAddress: string;
  email: string;
  locale?: "en" | "fr";
  type: LegacyEmailType;
  daysRemaining?: number;
}



function getEmailSubject(type: LegacyEmailType, locale: string): string {
  const subjects: Record<LegacyEmailType, Record<string, string>> = {
    heartbeat_warning: {
      en: `${APP_NAME} — Heartbeat Reminder`,
      fr: `${APP_NAME} — Rappel Heartbeat`
    },
    heartbeat_critical: {
      en: `${APP_NAME} — ⚠️ Legacy Will Trigger Soon`,
      fr: `${APP_NAME} — ⚠️ Héritage Imminent`
    },
    legacy_activated: {
      en: `${APP_NAME} — Digital Legacy Activated`,
      fr: `${APP_NAME} — Héritage Numérique Activé`
    },
    legacy_revoked: {
      en: `${APP_NAME} — Digital Legacy Revoked`,
      fr: `${APP_NAME} — Héritage Numérique Révoqué`
    },
    claim_ready: {
      en: `${APP_NAME} — A Legacy You Can Claim Is Ready`,
      fr: `${APP_NAME} — Un héritage que vous pouvez réclamer est disponible`
    }
  };
  return subjects[type][locale] || subjects[type]["en"];
}

function getEmailBody(
type: LegacyEmailType,
locale: string,
daysRemaining?: number)
: string {
  const l = locale === "fr" ? "fr" : "en";
  const days = formatDaysRemaining(daysRemaining);

  const title: Record<LegacyEmailType, Record<string, string>> = {
    heartbeat_warning: {
      en: "Heartbeat Reminder",
      fr: "Rappel Heartbeat"
    },
    heartbeat_critical: {
      en: "⚠️ Your Legacy Will Trigger Soon",
      fr: "⚠️ Votre Héritage Se Déclenchera Bientôt"
    },
    legacy_activated: {
      en: "Digital Legacy Activated",
      fr: "Héritage Numérique Activé"
    },
    legacy_revoked: {
      en: "Digital Legacy Revoked",
      fr: "Héritage Numérique Révoqué"
    },
    claim_ready: {
      en: "Legacy Inactivity Deadline Reached",
      fr: "Délai d'inactivité de votre héritage atteint"
    }
  };

  const message: Record<LegacyEmailType, Record<string, string>> = {
    heartbeat_warning: {
      en: `Your VaultKeepR heartbeat hasn't been updated recently. You have approximately <strong>${days} days</strong> remaining before your legacy triggers.<br><br>Simply open VaultKeepR and sync your vault to reset the timer.`,
      fr: `Votre heartbeat VaultKeepR n'a pas été mis à jour récemment. Il vous reste environ <strong>${days} jours</strong> avant le déclenchement de votre héritage.<br><br>Ouvrez simplement VaultKeepR et synchronisez votre coffre pour réinitialiser le timer.`
    },
    heartbeat_critical: {
      en: `<strong>Critical:</strong> Your legacy will trigger in <strong>${days} days</strong>. Once the delay and the grace period are over, a beneficiary can claim the legacy with their registered account or with the link received by email; once the claim is validated, our server lets them open their part of the vault. ${LINK_NOTICE_EN}<br><br>If you're still active, open VaultKeepR immediately to send a heartbeat.`,
      fr: `<strong>Critique :</strong> Votre héritage se déclenchera dans <strong>${days} jours</strong>. Une fois le délai et la période de grâce écoulés, un bénéficiaire peut réclamer l'héritage avec son compte enregistré ou avec le lien reçu par e-mail ; une fois la réclamation validée, notre serveur le laisse ouvrir sa part du coffre. ${LINK_NOTICE_FR}<br><br>Si vous êtes toujours actif, ouvrez VaultKeepR immédiatement pour envoyer un heartbeat.`
    },
    legacy_activated: {
      en: `Your digital legacy is armed. An encrypted envelope is prepared for each beneficiary, and your beneficiaries are registered on Base with the inactivity period you chose. The contract keeps a reference and the delays; the encrypted envelope is stored off the blockchain. When that period and the grace period are over, a beneficiary can claim the legacy with their registered account or with the link received by email; once the claim is validated, our server lets them open and decrypt their part. ${LINK_NOTICE_EN}<br><br>As long as you keep using VaultKeepR normally, your heartbeat resets automatically.`,
      fr: `Votre héritage numérique est armé. Une enveloppe chiffrée est préparée pour chaque bénéficiaire, et vos bénéficiaires sont enregistrés on-chain avec la période d'inactivité que vous avez choisie. Le contrat garde une référence et les délais ; l'enveloppe chiffrée est stockée hors de la blockchain. Une fois cette période et la période de grâce écoulées, un bénéficiaire peut réclamer l'héritage avec son compte enregistré ou avec le lien reçu par e-mail ; une fois la réclamation validée, notre serveur le laisse ouvrir et déchiffrer sa part. ${LINK_NOTICE_FR}<br><br>Tant que vous utilisez VaultKeepR normalement, votre heartbeat se réinitialise automatiquement.`
    },
    legacy_revoked: {
      en: `Your digital legacy has been revoked. Your beneficiaries are removed from the on-chain record and can no longer claim the legacy.`,
      fr: `Votre héritage numérique a été révoqué. Vos bénéficiaires sont retirés de l'enregistrement on-chain et ne peuvent plus réclamer l'héritage.`
    },
    claim_ready: {
      en: `You are designated as a beneficiary of a VaultKeepR digital legacy whose inactivity deadline has been reached. You can now claim the legacy with your registered account or with the link received by email; once the claim is validated, our server lets you open the encrypted part set aside for you.<br><br>Open the private link the person who designated you handed over: it sends the claim. ${LINK_NOTICE_EN} Depending on how the beneficiary is designated, network fees may remain the beneficiary's responsibility.`,
      fr: `Vous êtes désigné(e) bénéficiaire d'un héritage numérique VaultKeepR dont le délai d'inactivité est atteint. Vous pouvez désormais réclamer l'héritage avec votre compte enregistré ou avec le lien reçu par e-mail ; une fois la réclamation validée, notre serveur vous laisse ouvrir la part chiffrée qui vous est destinée.<br><br>Ouvrez le lien privé que la personne qui vous a désigné(e) vous a remis : il envoie la réclamation. ${LINK_NOTICE_FR} Selon le mode de désignation, des frais de réseau peuvent rester à la charge du bénéficiaire.`
    }
  };

  return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="margin:0;padding:0;background:#0d0808;font-family:'Inter',system-ui,-apple-system,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#0d0808;padding:40px 16px;">
    <tr><td align="center">
      <table width="520" cellpadding="0" cellspacing="0" style="max-width:520px;width:100%;">
        <!-- Logo -->
        <tr><td align="center" style="padding-bottom:32px;">
          <img src="https://vaultkeepr.xyz/icon-512.png" width="48" height="48" alt="${APP_NAME}" style="border-radius:12px;" />
        </td></tr>
        <!-- Card -->
        <tr><td style="background:#1a1212;border:1px solid rgba(212,77,77,0.25);border-radius:16px;padding:40px 32px;">
          <h1 style="margin:0 0 16px;font-size:22px;font-weight:700;color:#f0e6e6;text-align:center;">${title[type][l]}</h1>
          <p style="margin:0 0 24px;font-size:14px;color:#c4a8a8;line-height:1.7;text-align:center;">${message[type][l]}</p>
          ${type.startsWith("heartbeat") ? `
          <!-- Days counter -->
          <div style="background:rgba(212,77,77,0.08);border:1px solid rgba(212,77,77,${type === "heartbeat_critical" ? "0.5" : "0.2"});border-radius:12px;padding:20px;text-align:center;margin-bottom:24px;">
            <div style="font-size:36px;font-weight:800;color:${type === "heartbeat_critical" ? "#e74c4c" : "#d44d4d"};">${days}</div>
            <div style="font-size:12px;color:#9e8585;text-transform:uppercase;letter-spacing:1px;margin-top:4px;">${l === "fr" ? "jours restants" : "days remaining"}</div>
          </div>
          ` : ""}
          <!-- Privacy note -->
          <div style="border-top:1px solid rgba(255,255,255,0.06);padding-top:16px;">
            <p style="margin:0;font-size:11px;color:#6a5555;text-align:center;line-height:1.5;">
              ${l === "fr" ?
  "Cet email ne contient aucune donnée sensible. Vos clés et mots de passe ne sont jamais accessibles par notre serveur." :
  "This email contains no sensitive data. Your keys and passwords are never accessible by our server."}
            </p>
          </div>
        </td></tr>
        <!-- Footer -->
        <tr><td style="padding-top:24px;text-align:center;">
          <p style="margin:0;font-size:11px;color:#4a3838;">${APP_NAME} — Decentralized. Private. Yours.</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}



export async function POST(request: NextRequest) {

  const ip = getClientIp(request.headers);
  const rl = await checkRateLimit(`legacy-notify:${ip}`, {
    max: 20,
    windowMs: 60_000
  });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterMs);


  const authHeader = request.headers.get("authorization");
  if (!CRON_SECRET || authHeader !== `Bearer ${CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }


  let body: LegacyNotificationBody;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }


  if (!body.ownerAddress || !isAddress(body.ownerAddress)) {
    return NextResponse.json(
      { error: "Invalid ownerAddress" },
      { status: 400 }
    );
  }
  if (!body.email || !body.email.includes("@")) {
    return NextResponse.json({ error: "Invalid email" }, { status: 400 });
  }
  if (!isLegacyEmailType(body.type)) {
    return NextResponse.json({ error: "Invalid type" }, { status: 400 });
  }

  const locale = body.locale === "fr" ? "fr" : "en";


  try {
    const transporter = nodemailer.createTransport({
      host: SMTP_HOST,
      port: SMTP_PORT,
      secure: false,
      auth: SMTP_USER ? { user: SMTP_USER, pass: SMTP_PASS } : undefined,
      tls: { rejectUnauthorized: process.env.SMTP_TLS_REJECT_UNAUTHORIZED !== "false" }
    });

    await transporter.sendMail({
      from: `${APP_NAME} <noreply@${MAIL_DOMAIN}>`,
      to: body.email,
      subject: getEmailSubject(body.type, locale),
      html: getEmailBody(body.type, locale, body.daysRemaining)
    });

    console.log("[legacy/notify] Notification email sent");
    return NextResponse.json({ ok: true, sent: true });
  } catch (e: any) {
    console.error("[legacy/notify] SMTP error:", e.message);
    return NextResponse.json({ ok: false, error: "Email send failed" }, { status: 500 });
  }
}