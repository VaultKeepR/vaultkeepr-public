import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";
import { isAddress } from "viem";
import nodemailer from "nodemailer";
import { buildLegacyNotifyEmailHtml, getLegacyNotifySubject, type LegacyEmailType } from "@/lib/emails/legacyNotify";
import { normalizeEmailLocale } from "@/lib/emails/theme";

const APP_NAME = "VaultKeepR";
const CRON_SECRET = process.env.LEGACY_CRON_SECRET || process.env.CRON_SECRET;
const MAIL_DOMAIN = process.env.MAIL_DOMAIN || "vaultkeepr.xyz";
const SMTP_HOST = process.env.SMTP_HOST || "127.0.0.1";
const SMTP_PORT = parseInt(process.env.SMTP_PORT || "25", 10);
const SMTP_USER = process.env.SMTP_USER || "";
const SMTP_PASS = process.env.SMTP_PASS || "";

const LEGACY_EMAIL_TYPES: readonly LegacyEmailType[] = [
  "heartbeat_warning",
  "heartbeat_critical",
  "legacy_activated",
  "legacy_revoked",
  "claim_ready",
];

function isLegacyEmailType(value: unknown): value is LegacyEmailType {
  return typeof value === "string" && (LEGACY_EMAIL_TYPES as readonly string[]).includes(value);
}

interface LegacyNotificationBody {
  ownerAddress: string;
  email: string;
  locale?: "en" | "fr";
  type: LegacyEmailType;
  daysRemaining?: number;
}

export async function POST(request: NextRequest) {
  const ip = getClientIp(request.headers);
  const rl = await checkRateLimit(`legacy-notify:${ip}`, {
    max: 20,
    windowMs: 60_000,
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
    return NextResponse.json({ error: "Invalid ownerAddress" }, { status: 400 });
  }
  if (!body.email || !body.email.includes("@")) {
    return NextResponse.json({ error: "Invalid email" }, { status: 400 });
  }
  if (!isLegacyEmailType(body.type)) {
    return NextResponse.json({ error: "Invalid type" }, { status: 400 });
  }

  const locale = normalizeEmailLocale(body.locale, "en");

  try {
    const transporter = nodemailer.createTransport({
      host: SMTP_HOST,
      port: SMTP_PORT,
      secure: false,
      auth: SMTP_USER ? { user: SMTP_USER, pass: SMTP_PASS } : undefined,
      tls: { rejectUnauthorized: process.env.SMTP_TLS_REJECT_UNAUTHORIZED !== "false" },
    });

    await transporter.sendMail({
      from: `${APP_NAME} <noreply@${MAIL_DOMAIN}>`,
      to: body.email,
      subject: getLegacyNotifySubject(body.type, locale),
      html: buildLegacyNotifyEmailHtml(body.type, locale, body.daysRemaining),
    });

    const at = body.email.indexOf("@");
    const maskedEmail = at > 0 ? `${body.email.slice(0, 1)}***@***` : "***";
    console.log(`[legacy/notify] Email ${body.type} sent to ${maskedEmail}`);
    return NextResponse.json({ ok: true, sent: true });
  } catch (e: any) {
    console.error("[legacy/notify] SMTP error:", e.message);
    return NextResponse.json({ ok: false, error: "Email send failed" }, { status: 500 });
  }
}
