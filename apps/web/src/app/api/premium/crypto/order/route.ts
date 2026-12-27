import { NextRequest, NextResponse } from "next/server";
import { randomBytes, randomUUID } from "crypto";
import { getCryptoOrdersStore, persistCryptoOrdersStore, getNextDerivationIndex, CryptoCurrency } from "../store";
import { generateDepositAddress } from "@/lib/crypto/hdWallet";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";




const VALID_COUPONS: Record<string, {discountPercent: number;label: string;}> = {
  "UNEED-VAULTKEEPR-30": { discountPercent: 30, label: "Uneed Launch" },
  "VK-COMMUNITY-30": { discountPercent: 30, label: "Community" }
};

export async function POST(request: NextRequest) {
  const ip = getClientIp(request.headers);
  const rl = await checkRateLimit(ip, { max: 5, windowMs: 60_000 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterMs, "crypto/order");
  try {
    const body = await request.json();
    const currency = body.currency as CryptoCurrency;
    const couponCode = (body.couponCode as string || "").trim().toUpperCase();

    if (!["USDC", "ETH", "BTC", "SOL"].includes(currency)) {
      return NextResponse.json({ error: "Invalid currency" }, { status: 400 });
    }


    const index = getNextDerivationIndex(currency);


    const address = generateDepositAddress(currency, index);

    const BASE_PRICE_EUR = 299;


    let discountPercent = 0;
    let couponLabel = "";
    if (couponCode && VALID_COUPONS[couponCode]) {
      discountPercent = VALID_COUPONS[couponCode].discountPercent;
      couponLabel = VALID_COUPONS[couponCode].label;
    }
    const LIFETIME_PRICE_EUR = Math.round(BASE_PRICE_EUR * (1 - discountPercent / 100));


    let rates: Record<string, number> = {};
    try {
      const cgRes = await fetch("https://api.coingecko.com/api/v3/simple/price?ids=usd-coin,ethereum,bitcoin,solana&vs_currencies=eur", {
        next: { revalidate: 60 }
      });
      if (cgRes.ok) {
        const data = await cgRes.json();
        rates = {
          USDC: data["usd-coin"]?.eur,
          ETH: data.ethereum?.eur,
          BTC: data.bitcoin?.eur,
          SOL: data.solana?.eur
        };
      }
    } catch (e) {
      console.warn("CoinGecko API failed, using fallbacks", e);
    }


    const getAmount = (coin: string, fallbackRate: number, decimals: number) => {
      const rate = rates[coin] || fallbackRate;
      return (LIFETIME_PRICE_EUR / rate).toFixed(decimals);
    };

    const amounts: Record<CryptoCurrency, string> = {
      USDC: getAmount("USDC", 0.93, 2),
      ETH: getAmount("ETH", 3000, 5),
      BTC: getAmount("BTC", 62000, 5),
      SOL: getAmount("SOL", 140, 2)
    };

    // The orderId used to be the only thing protecting the license key handed out by
    // /api/premium/crypto/status. It travels in URLs, so it is not a secret: the key is
    // now gated by claimSecret, sent back in a header and never in a URL.
    const orderId = `ord_${randomUUID()}`;
    const claimSecret = randomBytes(32).toString("hex");
    const durationMinutes = currency === "BTC" ? 120 : 20;
    const expiresAt = new Date(Date.now() + durationMinutes * 60000).toISOString();

    const orderStore = getCryptoOrdersStore();
    orderStore.set(orderId, {
      orderId,
      index,
      currency,
      address,
      amount: amounts[currency],
      createdAt: new Date().toISOString(),
      expiresAt,
      status: "pending",
      claimSecret
    });
    persistCryptoOrdersStore();

    return NextResponse.json({
      orderId,
      address,
      amount: amounts[currency],
      currency,
      expiresAt,
      claimSecret,
      ...(discountPercent > 0 && {
        discount: {
          code: couponCode,
          percent: discountPercent,
          label: couponLabel,
          originalPriceEur: BASE_PRICE_EUR,
          finalPriceEur: LIFETIME_PRICE_EUR
        }
      })
    });
  } catch (error) {
    console.error("[Crypto Order] Error:", error);
    return NextResponse.json({ error: "Failed to generate order" }, { status: 500 });
  }
}