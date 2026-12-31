import { NextRequest, NextResponse } from "next/server";
import { randomInt } from "crypto";
import { ethers } from "ethers";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";
import { getCidStore, persistCidStore } from "@/app/api/vault-cid/store";
import { unpinCid } from "@/app/api/ipfs/unpin";
import { normalizeAndValidateAddress } from "@/lib/cors";
import { isValidEmailAddress } from "@/lib/emailValidation";
import { buildVaultDeleteOtpEmailHtml, getVaultDeleteSubject } from "@/lib/emails/vaultDelete";
import { resolveEmailLocale } from "@/lib/emails/theme";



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
  const locale = resolveEmailLocale(o.locale, request.headers.get("accept-language"), "en");

  try {
    const { Resend: ResendClient } = await import("resend");
    const resend = new ResendClient(process.env.RESEND_API_KEY);
    const { error } = await resend.emails.send({
      from: getFromHeader(),
      to: email,
      subject: getVaultDeleteSubject(locale),
      html: buildVaultDeleteOtpEmailHtml({ locale, code, accountAddress: walletAddress })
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