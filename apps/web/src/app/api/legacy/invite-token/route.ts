










import { NextResponse } from "next/server";
import { isAddress } from "viem";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";
import { issueInviteToken, resolveInviteToken } from "./store";

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || "https://app.vaultkeepr.xyz";

export async function POST(req: Request) {
  const ip = getClientIp(req.headers);
  const rl = checkRateLimit(ip, { max: 20, windowMs: 60_000 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterMs, "legacy/invite-token");

  try {
    const body = await req.json();
    const { ownerAddress } = body;
    if (!ownerAddress || !isAddress(ownerAddress)) {
      return NextResponse.json({ error: "Invalid owner address" }, { status: 400 });
    }
    const token = issueInviteToken(ownerAddress);
    return NextResponse.json({
      token,
      link: `${APP_URL}/legacy/invite#${token}`
    });
  } catch (error: any) {
    console.error("[legacy/invite-token] Error:", error);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}








export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const token = searchParams.get("token");
  if (!token) {
    return NextResponse.json({ error: "Token is required" }, { status: 400 });
  }
  const entry = resolveInviteToken(token);
  if (!entry) {
    return NextResponse.json({ error: "Invalid or expired invite" }, { status: 404 });
  }
  return NextResponse.json({ ownerAddress: entry.ownerAddress, version: entry.version });
}