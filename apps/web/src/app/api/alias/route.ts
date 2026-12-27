import { NextRequest, NextResponse } from "next/server";
import { OWNER_ACTIONS } from "@/lib/ownerProof";
import { checkOwnerRequestAccess } from "@/lib/walletAuth";
import {
  findUserByWallet,
  ensureUser,
  createAlias,
  listAliasesByUserId,
  generateRandomAlias,
  isLocalPartTaken } from
"@vaultkeepr/alias";
import { aliasDbErrorResponse } from "./alias-db-error";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";
import { normalizeAndValidateAddress } from "@/lib/cors";
import { isWalletPremium } from "../premium/checkPremium";



export async function GET(request: NextRequest) {
  const rl = await checkRateLimit(`alias:${getClientIp(request.headers)}`, { max: 10, windowMs: 60_000 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterMs);

  const walletAddress = request.nextUrl.searchParams.get("wallet");
  const signature = request.nextUrl.searchParams.get("signature");
  const message = request.nextUrl.searchParams.get("message");
  const delegationSignature = request.nextUrl.searchParams.get("delegationSignature");
  const sessionId = request.nextUrl.searchParams.get("sessionId") || "";
  const expiryTimestamp = parseInt(request.nextUrl.searchParams.get("expiryTimestamp") || "0", 10);
  const normalized = normalizeAndValidateAddress(walletAddress || "");

  if (!normalized) {
    return NextResponse.json({ error: "adresse de compte requise" }, { status: 400 });
  }

  const valid = await checkOwnerRequestAccess({
    walletAddress: normalized,
    delegationSignature: delegationSignature || "",
    sessionId: sessionId || "",
    expiryTimestamp,
    signature: signature || "",
    message: message || "",
    allowed: OWNER_ACTIONS.aliasList
  });

  if (!valid) {
    const hasCreds = delegationSignature || signature;
    return NextResponse.json(
      { error: hasCreds ? delegationSignature ? "Délégation invalide ou expirée" : "Signature invalide" : "signature ou délégation requis" },
      { status: hasCreds ? 403 : 400 }
    );
  }

  try {
    const user = await findUserByWallet(normalized);
    if (!user) {
      return NextResponse.json({ aliases: [], mainAddress: null, mainAliasActive: null });
    }

    const aliases = await listAliasesByUserId(user.id);
    const domain = process.env.ALIAS_DOMAIN || "vaultkeepr.xyz";
    return NextResponse.json({
      mainAddress: `${user.username}@${domain}`,
      mainAliasActive: user.main_alias_active !== false,
      aliases: aliases.map((a) => ({
        id: a.id,
        address: `${a.local_part}@${domain}`,
        siteName: a.site_name,
        active: a.active,
        createdAt: a.created_at
      }))
    });
  } catch (e) {
    return aliasDbErrorResponse(e, "[api/alias GET]");
  }
}

export async function POST(request: NextRequest) {
  const rl = await checkRateLimit(`alias:${getClientIp(request.headers)}`, { max: 10, windowMs: 60_000 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterMs);

  let body: {
    walletAddress?: string;
    signature?: string;
    message?: string;
    delegationSignature?: string;
    sessionId?: string;
    expiryTimestamp?: number;
    realDestination?: string;
    publicKeyArmored?: string;
    siteName?: string;
    licenseKey?: string;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Body JSON invalide" }, { status: 400 });
  }

  const walletAddress = normalizeAndValidateAddress(body.walletAddress || "");
  const signature = (body.signature || "").trim();
  const message = (body.message || "").trim();
  const delegationSignature = (body.delegationSignature || "").trim();
  const sessionId = (body.sessionId || "").trim();
  const expiryTimestamp = typeof body.expiryTimestamp === "number" ? body.expiryTimestamp : 0;
  const realDestination = (body.realDestination || "").trim().toLowerCase();
  const publicKeyArmored = body.publicKeyArmored?.trim() || null;
  const siteName = body.siteName?.trim() || null;

  if (!walletAddress) {
    return NextResponse.json({ error: "adresse de compte requise" }, { status: 400 });
  }
  if (!realDestination) {
    return NextResponse.json({ error: "realDestination requis" }, { status: 400 });
  }

  const valid = await checkOwnerRequestAccess({
    walletAddress,
    delegationSignature,
    sessionId,
    expiryTimestamp,
    signature,
    message,
    allowed: OWNER_ACTIONS.aliasCreate
  });
  if (!valid) {
    return NextResponse.json(
      { error: delegationSignature ? "Délégation invalide ou expirée" : "signature, message requis ou invalides" },
      { status: 403 }
    );
  }


  const licenseKey = (body.licenseKey || "").trim() || undefined;
  if (!isWalletPremium(walletAddress, licenseKey)) {
    return NextResponse.json(
      { error: "Premium requis pour créer des alias email." },
      { status: 403 }
    );
  }

  try {
    const user = await ensureUser(walletAddress, realDestination, publicKeyArmored);

    let localPart = generateRandomAlias(8);
    for (let i = 0; i < 20; i++) {
      if (!(await isLocalPartTaken(localPart))) break;
      localPart = generateRandomAlias(8);
    }

    const alias = await createAlias(user.id, localPart, siteName);
    const domain = process.env.ALIAS_DOMAIN || "vaultkeepr.xyz";

    return NextResponse.json({
      id: alias.id,
      address: `${alias.local_part}@${domain}`,
      siteName: alias.site_name,
      active: alias.active
    });
  } catch (e) {
    return aliasDbErrorResponse(e, "[api/alias POST]");
  }
}