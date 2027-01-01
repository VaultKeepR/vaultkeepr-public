import { NextRequest, NextResponse } from "next/server";
import { getStripeServer } from "@/lib/stripeServer";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";
import { resolveEmailLocale } from "@/lib/emails/theme";


const PRICE_IDS: Record<string, {year: string;month: string;}> = {
  premium: {
    year: process.env.STRIPE_PREMIUM_PRICE_ID || "",
    month: process.env.STRIPE_PREMIUM_MONTHLY_PRICE_ID || ""
  },
  pro: {
    year: process.env.STRIPE_PRO_PRICE_ID || "",
    month: process.env.STRIPE_PRO_MONTHLY_PRICE_ID || ""
  },
  ultimate: {
    year: process.env.STRIPE_ULTIMATE_PRICE_ID || "",
    month: process.env.STRIPE_ULTIMATE_MONTHLY_PRICE_ID || ""
  }
};

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

export async function POST(request: NextRequest) {

  const ip = getClientIp(request.headers);
  const rl = await checkRateLimit(`checkout:${ip}`, { max: 5, windowMs: 60_000 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterMs);
  if (!process.env.STRIPE_SECRET_KEY) {
    return NextResponse.json({ error: "Stripe non configuré" }, { status: 500 });
  }
  let body: {
    email?: string;
    successUrl?: string;
    cancelUrl?: string;
    billing?: "year" | "month";
    plan?: "premium" | "pro" | "ultimate";
    locale?: string;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Body JSON invalide" }, { status: 400 });
  }
  const email = typeof body.email === "string" ? body.email.trim() : "";
  if (!email) {
    return NextResponse.json({ error: "Email requis" }, { status: 400 });
  }
  const plan = body.plan || "premium";
  const billing = body.billing === "month" ? "month" : "year";
  const locale = resolveEmailLocale(body.locale, request.headers.get("accept-language"), "en");
  const planPrices = PRICE_IDS[plan];
  if (!planPrices) {
    return NextResponse.json({ error: "Plan inconnu" }, { status: 400 });
  }
  const priceId = planPrices[billing]?.trim();
  if (!priceId) {
    return NextResponse.json(
      { error: `Price ID non configuré pour ${plan} / ${billing}` },
      { status: 500 }
    );
  }
  const successUrl = body.successUrl || `${APP_URL}/premium?success=true`;
  const cancelUrl = body.cancelUrl || `${APP_URL}/premium?canceled=true`;

  const stripe = getStripeServer();

  try {
    const price = await stripe.prices.retrieve(priceId);
    const mode = price.recurring ? "subscription" : "payment";

    const session = await stripe.checkout.sessions.create({
      mode,
      payment_method_types: ["card"],
      line_items: [
      {
        price: priceId,
        quantity: 1
      }],

      customer_email: email,
      success_url: successUrl,
      cancel_url: cancelUrl,
      metadata: { email, billing, plan, locale }
    });
    return NextResponse.json({ url: session.url });
  } catch (e) {
    console.error("[checkout]", e);
    return NextResponse.json(
      { error: "Erreur Stripe" },
      { status: 500 }
    );
  }
}