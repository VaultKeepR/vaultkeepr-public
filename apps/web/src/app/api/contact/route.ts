import { NextRequest, NextResponse } from "next/server";
import type { Resend } from "resend";
import { APP_NAME } from "@/lib/branding";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";
import { verifyPow } from "@/lib/powVerify";
import type { PowChallenge } from "@/lib/pow";
import { isValidEmailAddress } from "@/lib/emailValidation";

const MAX_MESSAGE = 8000;
const MAX_NAME = 200;

function isValidEmail(s: string): boolean {
  return isValidEmailAddress(s);
}
function parseEmailFromHeader(from: string): string | undefined {
  const trimmed = from.trim();
  const m = trimmed.match(/<([^>]+)>/);
  const candidate = (m?.[1] ?? trimmed).trim();
  return isValidEmail(candidate) ? candidate : undefined;
}

function getContactInbox(): string | undefined {
  const explicit = process.env.CONTACT_TO_EMAIL?.trim();
  if (explicit && isValidEmail(explicit)) return explicit;

  const security = process.env.NEXT_PUBLIC_SECURITY_EMAIL?.trim();
  if (security && isValidEmail(security)) return security;

  const premiumFrom = process.env.PREMIUM_FROM_EMAIL?.trim();
  if (premiumFrom) {
    const parsed = parseEmailFromHeader(premiumFrom);
    if (parsed) return parsed;
  }

  return undefined;
}

function getFromHeader(): string {
  return process.env.PREMIUM_FROM_EMAIL?.trim() || `VaultKeepR <noreply@vaultkeepr.xyz>`;
}

export async function POST(request: NextRequest) {

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }

  const o = body as Record<string, unknown>;


  const pow = o.pow as PowChallenge;
  if (!pow || !verifyPow(pow)) {
    return NextResponse.json({ error: "invalid_pow" }, { status: 403 });
  }


  if (typeof o.website === "string" && o.website.trim() !== "") {
    return NextResponse.json({ ok: true }, { status: 200 });
  }

  const name = typeof o.name === "string" ? o.name.trim().slice(0, MAX_NAME) : "";
  const email = typeof o.email === "string" ? o.email.trim() : "";
  const message = typeof o.message === "string" ? o.message.trim().slice(0, MAX_MESSAGE) : "";

  if (!name || !email || !message) {
    return NextResponse.json({ error: "required" }, { status: 400 });
  }
  if (!isValidEmail(email)) {
    return NextResponse.json({ error: "invalid_email" }, { status: 400 });
  }


  const rlKey = `contact:${getClientIp(request.headers)}`;
  const rl = await checkRateLimit(rlKey, { max: 3, windowMs: 60_000 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterMs);


  if (!process.env.RESEND_API_KEY?.trim()) {
    return NextResponse.json({ error: "missing_resend" }, { status: 503 });
  }
  const inbox = getContactInbox();
  if (!inbox) {
    return NextResponse.json({ error: "missing_inbox" }, { status: 503 });
  }

  const subject = `[${APP_NAME} Contact] ${name} <${email}>`;
  const html = `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"></head>
<body style="font-family: system-ui, sans-serif; line-height: 1.6; color: #333; max-width: 560px; margin: 0 auto; padding: 24px;">
  <p><strong>Name:</strong> ${escapeHtml(name)}</p>
  <p><strong>Email:</strong> ${escapeHtml(email)}</p>
  <p><strong>Message:</strong></p>
  <pre style="white-space: pre-wrap; word-break: break-word; background: #f5f5f5; padding: 16px; border-radius: 8px; font-size: 14px;">${escapeHtml(message)}</pre>
</body>
</html>`;

  try {
    const { Resend: ResendClient } = await import("resend");
    const resend = new ResendClient(process.env.RESEND_API_KEY);
    const { error } = await resend.emails.send({
      from: getFromHeader(),
      to: inbox,
      replyTo: email,
      subject,
      html
    });
    if (error) {
      console.error("[contact] Resend:", error);
      return NextResponse.json({ error: "send_failed" }, { status: 502 });
    }
    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (e) {
    console.error("[contact]", e);
    return NextResponse.json({ error: "send_failed" }, { status: 502 });
  }
}

function escapeHtml(s: string): string {
  return s.
  replace(/&/g, "&amp;").
  replace(/</g, "&lt;").
  replace(/>/g, "&gt;").
  replace(/"/g, "&quot;");
}