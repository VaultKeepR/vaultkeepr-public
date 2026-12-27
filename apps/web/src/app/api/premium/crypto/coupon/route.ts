import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";


const VALID_COUPONS: Record<string, {discountPercent: number;label: string;}> = {
  "UNEED-VAULTKEEPR-30": { discountPercent: 30, label: "Uneed Launch" },
  "VK-COMMUNITY-30": { discountPercent: 30, label: "Community" }
};






export async function POST(request: NextRequest) {
  const ip = getClientIp(request.headers);
  const rl = await checkRateLimit(ip, { max: 10, windowMs: 60_000 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterMs, "crypto/coupon");

  try {
    const body = await request.json();
    const code = (body.code as string || "").trim().toUpperCase();

    if (!code) {
      return NextResponse.json({ valid: false, error: "No coupon code provided" }, { status: 400 });
    }

    const coupon = VALID_COUPONS[code];
    if (!coupon) {
      return NextResponse.json({ valid: false, error: "Invalid coupon code" });
    }

    const BASE_PRICE_EUR = 299;
    const finalPrice = Math.round(BASE_PRICE_EUR * (1 - coupon.discountPercent / 100));

    return NextResponse.json({
      valid: true,
      code,
      discountPercent: coupon.discountPercent,
      label: coupon.label,
      originalPriceEur: BASE_PRICE_EUR,
      finalPriceEur: finalPrice
    });
  } catch {
    return NextResponse.json({ valid: false, error: "Invalid request" }, { status: 400 });
  }
}