import { NextRequest, NextResponse } from "next/server";
import { OWNER_ACTIONS } from "@/lib/ownerProof";
import { checkOwnerRequestAccess } from "@/lib/walletAuth";
import { findUserByWallet, setMainAliasActive } from "@vaultkeepr/alias";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";
import { normalizeAndValidateAddress } from "@/lib/cors";
import { aliasDbErrorResponse } from "../alias-db-error";



export async function PATCH(request: NextRequest) {

  const ip = getClientIp(request.headers);
  const rl = await checkRateLimit(`alias-main:${ip}`, { max: 10, windowMs: 60_000 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterMs);

  let body: {
    walletAddress?: string;
    signature?: string;
    message?: string;
    delegationSignature?: string;
    sessionId?: string;
    expiryTimestamp?: number;
    mainAliasActive?: boolean;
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

  if (typeof body.mainAliasActive !== "boolean") {
    return NextResponse.json({ error: "mainAliasActive (boolean) requis" }, { status: 400 });
  }

  if (!walletAddress) {
    return NextResponse.json({ error: "adresse de compte requise" }, { status: 400 });
  }

  const valid = await checkOwnerRequestAccess({
    walletAddress,
    delegationSignature,
    sessionId,
    expiryTimestamp,
    signature,
    message,
    allowed: OWNER_ACTIONS.aliasMain
  });
  if (!valid) {
    return NextResponse.json(
      { error: delegationSignature ? "Délégation invalide ou expirée" : "signature, message requis ou invalides" },
      { status: 403 }
    );
  }

  try {
    const user = await findUserByWallet(walletAddress);
    if (!user) {
      return NextResponse.json({ error: "Utilisateur non trouvé" }, { status: 404 });
    }

    await setMainAliasActive(user.id, body.mainAliasActive);
    return NextResponse.json({ ok: true, mainAliasActive: body.mainAliasActive });
  } catch (e) {
    return aliasDbErrorResponse(e, "[api/alias/main PATCH]");
  }
}