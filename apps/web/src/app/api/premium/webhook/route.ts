import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import {
  getLicenseKeysStore,
  getPremiumStore,
  mergePremiumUntil,
  persistPremiumStore,
  persistLicenseKeysStore,
} from "../store";
import { generateLicenseKey } from "@/lib/licenseKey";
import { getStripeServer } from "@/lib/stripeServer";
import { Resend } from "resend";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";
import { buildLicenseEmailHtml, getLicenseEmailSubject } from "@/lib/emails/premiumLicense";
import { normalizeEmailLocale, parseEmailLocale, type EmailLocale } from "@/lib/emails/theme";

const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET!;
const FROM_EMAIL = process.env.PREMIUM_FROM_EMAIL || "VaultKeepR <noreply@vaultkeepr.xyz>";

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
  const raw = sub as unknown as { current_period_end?: number };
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
  tier: string = "premium",
  locale: EmailLocale = "en"
): Promise<boolean> {
  if (!process.env.RESEND_API_KEY) {
    console.warn("[webhook] RESEND_API_KEY non configuré, email non envoyé");
    return false;
  }
  try {
    const resend = new Resend(process.env.RESEND_API_KEY);
    const { error } = await resend.emails.send({
      from: FROM_EMAIL,
      to,
      subject: getLicenseEmailSubject(locale, tier),
      html: buildLicenseEmailHtml({ locale, licenseKey, premiumUntil, tier }),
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
      ""
    ).trim();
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
    for (const record of licenseStore.values()) {
      if (record.stripeSessionId === session.id) {
        return NextResponse.json({ ok: true, duplicate: true });
      }
    }
    const locale = parseEmailLocale(session.metadata?.locale) ?? normalizeEmailLocale(session.locale, "en");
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
        typeof session.customer === "string" ? session.customer : undefined,
    });
    persistLicenseKeysStore();
    await sendLicenseEmail(email, licenseKey, premiumUntil, tier, locale);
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
