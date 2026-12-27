import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import {
  getLicenseKeysStore,
  getPremiumStore,
  mergePremiumUntil,
  persistPremiumStore,
  persistLicenseKeysStore } from
"../store";
import { generateLicenseKey } from "@/lib/licenseKey";
import { getStripeServer } from "@/lib/stripeServer";
import { Resend } from "resend";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";

const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET!;
const FROM_EMAIL = process.env.PREMIUM_FROM_EMAIL || "VaultKeepR <noreply@vaultkeepr.xyz>";
const APP_NAME = "VaultKeepR";

function getPremiumUntilOneYear(): string {
  const end = new Date();
  end.setFullYear(end.getFullYear() + 1);
  return end.toISOString().slice(0, 10);
}

function getPremiumUntilOneMonth(): string {
  const end = new Date();
  end.setMonth(end.getMonth() + 1);
  return end.toISOString().slice(0, 10);
}


function subscriptionCurrentPeriodEndUnix(sub: Stripe.Subscription): number | null {
  const raw = sub as unknown as {current_period_end?: number;};
  return typeof raw.current_period_end === "number" ? raw.current_period_end : null;
}

function invoiceSubscriptionId(invoice: Stripe.Invoice): string | null {
  const legacy = invoice as unknown as {
    subscription?: string | Stripe.Subscription | null;
  };
  if (legacy.subscription) {
    const s = legacy.subscription;
    return typeof s === "string" ? s : s.id;
  }
  const p = invoice.parent;
  if (!p || p.type !== "subscription_details" || !p.subscription_details) {
    return null;
  }
  const s = p.subscription_details.subscription;
  return typeof s === "string" ? s : s.id;
}

async function sendLicenseEmail(
to: string,
licenseKey: string,
premiumUntil: string,
tier: string = "premium")
: Promise<boolean> {
  if (!process.env.RESEND_API_KEY) {
    console.warn("[webhook] RESEND_API_KEY non configuré, email non envoyé");
    return false;
  }
  const formattedDate = new Date(premiumUntil).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric"
  });
  const displayTier = tier === "cloud_pro" ? "Cloud Pro" : tier.charAt(0).toUpperCase() + tier.slice(1);
  try {
    const resend = new Resend(process.env.RESEND_API_KEY);
    const { error } = await resend.emails.send({
      from: FROM_EMAIL,
      to,
      subject: `${APP_NAME} ${displayTier} — Your License Key / Votre clé de licence`,
      html: `
<!DOCTYPE html>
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
          <h1 style="margin:0 0 8px;font-size:22px;font-weight:700;color:#f0e6e6;text-align:center;">Thank you for your purchase!</h1>
          <p style="margin:0 0 28px;font-size:14px;color:#9e8585;text-align:center;">Merci pour votre achat — votre licence ${displayTier} est active.</p>
          <!-- License Key Box -->
          <div style="background:rgba(212,77,77,0.06);border:1px solid rgba(212,77,77,0.2);border-radius:12px;padding:24px 20px;text-align:center;margin-bottom:24px;">
            <p style="margin:0 0 10px;font-size:12px;color:#9e8585;text-transform:uppercase;letter-spacing:1px;font-weight:600;">License Key / Clé d'activation</p>
            <div style="font-size:18px;font-weight:700;letter-spacing:2px;color:#d44d4d;font-family:'SF Mono',Monaco,monospace;padding:8px 0;word-break:break-all;">${licenseKey}</div>
          </div>
          <!-- Validity -->
          <div style="background:rgba(255,255,255,0.03);border-radius:8px;padding:14px 20px;margin-bottom:24px;">
            <p style="margin:0;font-size:13px;color:#9e8585;text-align:center;">
              Valid until / Valide jusqu'au <strong style="color:#f0e6e6;">${formattedDate}</strong>
            </p>
          </div>
          <!-- Instructions -->
          <div style="border-top:1px solid rgba(255,255,255,0.06);padding-top:20px;">
            <p style="margin:0 0 6px;font-size:13px;font-weight:600;color:#f0e6e6;">How to activate / Comment activer :</p>
            <p style="margin:0;font-size:13px;color:#9e8585;line-height:1.7;">
              Web / Extension → Settings › Premium › Enter key<br>
              iOS / Android → Settings › Activate License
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
</html>
`
    });
    if (error) {
      console.error("[webhook] Resend error:", error);
      return false;
    }
    return true;
  } catch (e) {
    console.error("[webhook] Email send error:", e);
    return false;
  }
}

export async function POST(request: NextRequest) {

  const ip = getClientIp(request.headers);
  const rl = await checkRateLimit(`stripe-webhook:${ip}`, { max: 100, windowMs: 60_000 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterMs);

  if (!webhookSecret) {
    return NextResponse.json({ error: "Webhook non configuré" }, { status: 500 });
  }
  let stripe: Stripe;
  try {
    stripe = getStripeServer();
  } catch {
    return NextResponse.json({ error: "Stripe non configuré" }, { status: 500 });
  }
  const body = await request.text();
  const sig = request.headers.get("stripe-signature");
  if (!sig) {
    return NextResponse.json({ error: "Signature manquante" }, { status: 400 });
  }
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(body, sig, webhookSecret);
  } catch (e) {
    console.error("[webhook] Signature invalide:", e);
    return NextResponse.json({ error: "Signature invalide" }, { status: 400 });
  }

  if (event.type === "checkout.session.completed") {
    const session = event.data.object as Stripe.Checkout.Session;
    const details = session.customer_details;
    const email = (
    session.customer_email ||
    details?.email ||
    session.metadata?.email ||
    "").
    trim();
    if (!email) {
      console.error("[webhook] Pas d'email dans la session");
      return NextResponse.json({ ok: true });
    }
    const billing = session.metadata?.billing === "month" ? "month" : "year";

    const plan = session.metadata?.plan;
    const tier: "premium" | "cloud_pro" | "ultimate" =
    plan === "pro" ? "cloud_pro" :
    plan === "ultimate" ? "ultimate" : "premium";
    let premiumUntil = billing === "month" ? getPremiumUntilOneMonth() : getPremiumUntilOneYear();
    let stripeSubscriptionId: string | undefined;
    if (session.mode === "subscription") {
      const subRef = session.subscription;
      const subId = typeof subRef === "string" ? subRef : subRef?.id;
      if (subId) {
        stripeSubscriptionId = subId;
        const sub = await stripe.subscriptions.retrieve(subId);
        const endUnix = subscriptionCurrentPeriodEndUnix(sub);
        if (endUnix !== null) {
          premiumUntil = new Date(endUnix * 1000).toISOString().slice(0, 10);
        }
      }
    }
    const licenseStore = getLicenseKeysStore();
    // Stripe delivers "at least once": a retried session must not mint a second key and
    // a second email.
    for (const record of licenseStore.values()) {
      if (record.stripeSessionId === session.id) {
        return NextResponse.json({ ok: true, duplicate: true });
      }
    }
    const licenseKey = generateLicenseKey();
    licenseStore.set(licenseKey, {
      premiumUntil,
      email,
      tier,
      billing,
      createdAt: new Date().toISOString(),
      stripeSubscriptionId,
      stripeSessionId: session.id,
      stripeCustomerId:
      typeof session.customer === "string" ? session.customer : undefined
    });
    persistLicenseKeysStore();
    await sendLicenseEmail(email, licenseKey, premiumUntil, tier);
    return NextResponse.json({ ok: true });
  }

  if (event.type === "invoice.paid") {
    const invoice = event.data.object as Stripe.Invoice;
    const subId = invoiceSubscriptionId(invoice);
    if (!subId) {
      return NextResponse.json({ ok: true });
    }
    const newUntil = new Date(invoice.period_end * 1000).toISOString().slice(0, 10);
    const invoiceCustomer =
    typeof invoice.customer === "string" ? invoice.customer : undefined;
    const licenseStore = getLicenseKeysStore();
    for (const record of licenseStore.values()) {
      if (record.stripeSubscriptionId !== subId) continue;
      record.premiumUntil = mergePremiumUntil(record.premiumUntil, newUntil);
      if (invoiceCustomer && !record.stripeCustomerId) {
        record.stripeCustomerId = invoiceCustomer;
      }


      if (record.devices && record.devices.length > 0) {
        const userStore = getPremiumStore();
        for (const dev of record.devices) {
          const merged = mergePremiumUntil(
            userStore.get(dev.deviceId),
            record.premiumUntil
          );
          userStore.set(dev.deviceId, merged);
        }
        persistPremiumStore();
      }
      persistLicenseKeysStore();
      break;
    }
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ ok: true });
}