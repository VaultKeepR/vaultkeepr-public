










import { NextResponse } from "next/server";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";
import { issueInviteToken, resolveInviteToken } from "./store";
import { authorizeLegacyOwnerAction } from "@/lib/legacyOwnerProof";

const APP_URL = (process.env.NEXT_PUBLIC_LANDING_ORIGIN || "https://vaultkeepr.xyz").replace(/\/$/, "");

export async function POST(req: Request) {
  const ip = getClientIp(req.headers);
  const rl = await checkRateLimit(ip, { max: 20, windowMs: 60_000 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterMs, "legacy/invite-token");

  try {
    const body = await req.json();
    const { ownerAddress, walletAddress, signature, message } = body;
    const auth = await authorizeLegacyOwnerAction({
      ownerAddress: typeof ownerAddress === "string" ? ownerAddress : "",
      walletAddress: typeof walletAddress === "string" ? walletAddress : undefined,
      signature: typeof signature === "string" ? signature : undefined,
      message: typeof message === "string" ? message : undefined,
      action: "legacyInviteToken",
    });
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }
    const token = issueInviteToken(auth.owner);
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