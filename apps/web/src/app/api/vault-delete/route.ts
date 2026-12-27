import { NextRequest, NextResponse } from "next/server";
import { randomInt } from "crypto";
import { ethers } from "ethers";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";
import { getCidStore, persistCidStore } from "@/app/api/vault-cid/store";
import { unpinCid } from "@/app/api/ipfs/unpin";
import { normalizeAndValidateAddress } from "@/lib/cors";
import { isValidEmailAddress } from "@/lib/emailValidation";



interface OtpEntry {
  code: string;
  email: string;
  walletAddress: string;
  createdAt: number;
  failedAttempts: number;
}

const OTP_TTL_MS = 10 * 60 * 1000;
const otpStore = new Map<string, OtpEntry>();

function cleanupOtps() {
  const now = Date.now();
  for (const [key, entry] of otpStore) {
    if (now - entry.createdAt > OTP_TTL_MS) otpStore.delete(key);
  }
}

function generateOtp(): string {
  return String(randomInt(100000, 1000000));
}

function isValidEmail(s: string): boolean {
  return isValidEmailAddress(s);
}

function getFromHeader(): string {
  return process.env.PREMIUM_FROM_EMAIL?.trim() || `VaultKeepR <noreply@vaultkeepr.xyz>`;
}


function verifySignature(walletAddress: string, message: string, signature: string): boolean {
  try {
    const recovered = ethers.verifyMessage(message, signature);
    return recovered.toLowerCase() === walletAddress.toLowerCase();
  } catch {
    return false;
  }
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
  const walletAddress = normalizeAndValidateAddress(typeof o.walletAddress === "string" ? o.walletAddress : "");
  const email = typeof o.email === "string" ? o.email.trim().toLowerCase() : "";
  const signature = typeof o.signature === "string" ? o.signature : "";
  const message = typeof o.message === "string" ? o.message : "";

  if (!walletAddress || !email || !signature || !message) {
    return NextResponse.json({ error: "missing_fields" }, { status: 400 });
  }
  if (!isValidEmail(email)) {
    return NextResponse.json({ error: "invalid_email" }, { status: 400 });
  }


  if (!verifySignature(walletAddress, message, signature)) {
    return NextResponse.json({ error: "invalid_signature" }, { status: 403 });
  }


  const expectedMessage = `VaultKeepR: Send deletion OTP for ${walletAddress.toLowerCase()} to ${email}`;
  if (message !== expectedMessage) {
    return NextResponse.json({ error: "invalid_message_format" }, { status: 400 });
  }


  const ip = getClientIp(request.headers);
  const rlKey = `vault-delete:${ip}`;
  const rl = await checkRateLimit(rlKey, { max: 3, windowMs: 600_000 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterMs);


  if (!process.env.RESEND_API_KEY?.trim()) {
    return NextResponse.json({ error: "email_not_configured" }, { status: 503 });
  }


  cleanupOtps();
  const code = generateOtp();
  const key = walletAddress.toLowerCase();
  otpStore.set(key, { code, email, walletAddress: key, createdAt: Date.now(), failedAttempts: 0 });


  try {
    const { Resend: ResendClient } = await import("resend");
    const resend = new ResendClient(process.env.RESEND_API_KEY);
    const { error } = await resend.emails.send({
      from: getFromHeader(),
      to: email,
      subject: "VaultKeepR — Verification Code / Code de vérification",
      html: `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="margin:0;padding:0;background:#0d0808;font-family:'Inter',system-ui,-apple-system,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#0d0808;padding:40px 16px;">
    <tr><td align="center">
      <table width="480" cellpadding="0" cellspacing="0" style="max-width:480px;width:100%;">
        <!-- Logo & Brand -->
        <tr><td align="center" style="padding-bottom:32px;">
          <img src="https://vaultkeepr.xyz/icon-512.png" width="48" height="48" alt="VaultKeepR" style="border-radius:12px;" />
        </td></tr>
        <!-- Card -->
        <tr><td style="background:#1a1212;border:1px solid rgba(212,77,77,0.25);border-radius:16px;padding:40px 32px;">
          <h1 style="margin:0 0 8px;font-size:20px;font-weight:700;color:#f0e6e6;text-align:center;">⚠️ Data Deletion Request</h1>
          <p style="margin:0 0 28px;font-size:13px;color:#9e8585;text-align:center;">Demande de suppression de données</p>
          <!-- OTP Box -->
          <div style="background:rgba(212,77,77,0.08);border:1px solid rgba(212,77,77,0.2);border-radius:12px;padding:28px 20px;text-align:center;margin-bottom:24px;">
            <p style="margin:0 0 12px;font-size:13px;color:#9e8585;">Your verification code / Votre code :</p>
            <div style="font-size:36px;font-weight:800;letter-spacing:10px;color:#d44d4d;font-family:'SF Mono',Monaco,monospace;padding:8px 0;">${code}</div>
            <p style="margin:12px 0 0;font-size:12px;color:#6b5555;">Valid for 10 minutes / Valide 10 minutes</p>
          </div>
          <p style="margin:0;font-size:13px;color:#6b5555;text-align:center;line-height:1.6;">
            If you did not request this, ignore this email.<br>
            Si vous n'avez pas demandé cela, ignorez cet email.
          </p>
        </td></tr>
        <!-- Footer -->
        <tr><td style="padding-top:24px;text-align:center;">
          <p style="margin:0 0 4px;font-size:11px;color:#4a3838;">Account: ${walletAddress.slice(0, 6)}…${walletAddress.slice(-4)}</p>
          <p style="margin:0;font-size:11px;color:#4a3838;">VaultKeepR — Decentralized. Private. Yours.</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`
    });
    if (error) {
      console.error("[vault-delete] Resend error:", error);
      return NextResponse.json({ error: "send_failed" }, { status: 502 });
    }

    const parts = email.split("@");
    const masked = parts[0].slice(0, 2) + "***@" + parts[1];
    return NextResponse.json({ ok: true, emailMasked: masked }, { status: 200 });
  } catch (e) {
    console.error("[vault-delete] send error:", e);
    return NextResponse.json({ error: "send_failed" }, { status: 502 });
  }
}




export async function DELETE(request: NextRequest) {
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
  const walletAddress = normalizeAndValidateAddress(typeof o.walletAddress === "string" ? o.walletAddress : "");
  const code = typeof o.code === "string" ? o.code.trim() : "";
  const signature = typeof o.signature === "string" ? o.signature : "";
  const message = typeof o.message === "string" ? o.message : "";

  if (!walletAddress || !code || !signature || !message) {
    return NextResponse.json({ error: "missing_fields" }, { status: 400 });
  }


  if (!verifySignature(walletAddress, message, signature)) {
    return NextResponse.json({ error: "invalid_signature" }, { status: 403 });
  }


  const ip = getClientIp(request.headers);
  const rl = await checkRateLimit(`vault-delete-verify:${ip}`, { max: 5, windowMs: 600_000 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterMs);


  const rlWallet = await checkRateLimit(`vault-delete-wallet:${walletAddress.toLowerCase()}`, { max: 5, windowMs: 600_000 });
  if (!rlWallet.allowed) return rateLimitResponse(rlWallet.retryAfterMs);


  cleanupOtps();
  const key = walletAddress.toLowerCase();
  const entry = otpStore.get(key);
  if (!entry) {
    return NextResponse.json({ error: "no_otp" }, { status: 400 });
  }
  if (Date.now() - entry.createdAt > OTP_TTL_MS) {
    otpStore.delete(key);
    return NextResponse.json({ error: "otp_expired" }, { status: 400 });
  }
  if (entry.code !== code) {

    entry.failedAttempts = (entry.failedAttempts || 0) + 1;
    if (entry.failedAttempts >= 3) {
      otpStore.delete(key);
      return NextResponse.json({ error: "too_many_attempts" }, { status: 400 });
    }
    return NextResponse.json({ error: "invalid_code" }, { status: 400 });
  }


  otpStore.delete(key);


  const cidStore = getCidStore();
  const cidEntry = cidStore.get(key);
  if (cidEntry?.cid) {
    console.log(`[vault-delete] Unpinning CID ${cidEntry.cid.slice(0, 12)}… for ${key.slice(0, 8)}…`);
    await unpinCid(cidEntry.cid);
  }


  cidStore.delete(key);
  persistCidStore();

  console.log(`[vault-delete] All data deleted for wallet ${key.slice(0, 8)}…`);
  return NextResponse.json({ ok: true }, { status: 200 });
}