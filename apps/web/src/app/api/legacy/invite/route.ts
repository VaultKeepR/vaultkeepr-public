














import { NextResponse } from "next/server";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";
import { buildInviteEmailHtml, getInviteSubject } from "@/lib/legacyEmails";
import { normalizeEmailLocale } from "@/lib/emails/theme";
import { authorizeLegacyOwnerAction } from "@/lib/legacyOwnerProof";
import { registerNotificationEmail } from "../emails/store";
import nodemailer from "nodemailer";

const APP_URL = (process.env.NEXT_PUBLIC_LANDING_ORIGIN || "https://vaultkeepr.xyz").replace(/\/$/, "");
const MAIL_DOMAIN = process.env.MAIL_DOMAIN || "vaultkeepr.xyz";
const SMTP_HOST = process.env.SMTP_HOST || "127.0.0.1";
const SMTP_PORT = parseInt(process.env.SMTP_PORT || "25", 10);

const SMTP_USER = process.env.SMTP_USER || "";
const SMTP_PASS = process.env.SMTP_PASS || "";

export async function POST(req: Request) {

  const ip = getClientIp(req.headers);
  const rl = await checkRateLimit(ip, { max: 10, windowMs: 60_000 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterMs, "legacy/invite");

  try {
    const body = await req.json();
    const { ownerAddress, beneficiary, claimUrl, locale = "en", walletAddress, signature, message } = body;
    const emailLocale = normalizeEmailLocale(locale, "en");

    const auth = await authorizeLegacyOwnerAction({
      ownerAddress: typeof ownerAddress === "string" ? ownerAddress : "",
      walletAddress: typeof walletAddress === "string" ? walletAddress : undefined,
      signature: typeof signature === "string" ? signature : undefined,
      message: typeof message === "string" ? message : undefined,
      action: "legacyInvite",
    });
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }
    if (!beneficiary?.label?.trim()) {
      return NextResponse.json({ error: "Label is required" }, { status: 400 });
    }
    if (!beneficiary.email) {
      return NextResponse.json({ error: "Email is required" }, { status: 400 });
    }

    // The private claim link carries the secret that opens the envelope, so it never travels through this server:
    // the owner hands it over themselves. This route only announces the designation.
    if (claimUrl !== undefined) {
      return NextResponse.json(
        { error: "The private claim link must not be sent through the server" },
        { status: 400 }
      );
    }
    const fragment = Buffer.from(JSON.stringify({ o: auth.owner }), "utf8").toString("base64");
    const inviteLink = `${APP_URL}/legacy/invite#${fragment}`;

    registerNotificationEmail(auth.owner, beneficiary.email);

    let emailSent = false;


    try {

      const transporter = nodemailer.createTransport({
        host: SMTP_HOST,
        port: SMTP_PORT,
        secure: false,
        auth: SMTP_USER ? { user: SMTP_USER, pass: SMTP_PASS } : undefined,
        tls: { rejectUnauthorized: process.env.SMTP_TLS_REJECT_UNAUTHORIZED !== "false" }
      });

      await transporter.sendMail({
        from: `VaultKeepR <noreply@${MAIL_DOMAIN}>`,
        to: beneficiary.email,
        subject: getInviteSubject(emailLocale),
        html: buildInviteEmailHtml(inviteLink, emailLocale)
      });

      emailSent = true;
      console.log("[legacy/invite] Invitation email sent");
    } catch (mailErr: any) {
      console.error("[legacy/invite] SMTP error:", mailErr.message);
    }

    return NextResponse.json({
      inviteLink,
      emailSent
    });
  } catch (error: any) {
    console.error("[legacy/invite] Error:", error);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}