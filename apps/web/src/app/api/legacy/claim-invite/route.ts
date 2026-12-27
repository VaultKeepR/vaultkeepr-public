import { NextResponse } from "next/server";
import { isAddress } from "viem";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";
import { registerNotificationEmail } from "../emails/store";
import { authorizeLegacyOwnerAction } from "@/lib/legacyOwnerProof";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Une adresse enregistrée ici sert uniquement à la notification « héritage
 * réclamable » envoyée par check-expiry. Aucun lien privé ne transite par ce
 * serveur : le secret reste chez le propriétaire.
 */
function isValidEmail(value: unknown): value is string {
  return typeof value === "string" && value.length <= 254 && EMAIL_PATTERN.test(value.trim());
}

export async function POST(req: Request) {
  const ip = getClientIp(req.headers);
  const rl = await checkRateLimit(ip, { max: 10, windowMs: 60_000 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterMs, "legacy/claim-invite");

  try {
    const body = await req.json();
    const { ownerAddress, email, locale = "en", walletAddress, signature, message } = body;

    const auth = await authorizeLegacyOwnerAction({
      ownerAddress: typeof ownerAddress === "string" ? ownerAddress : "",
      walletAddress: typeof walletAddress === "string" ? walletAddress : undefined,
      signature: typeof signature === "string" ? signature : undefined,
      message: typeof message === "string" ? message : undefined,
      action: "legacyClaimInvite",
    });
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }
    if (!isValidEmail(email)) {
      return NextResponse.json({ error: "Email is required" }, { status: 400 });
    }
    const isFr = locale === "fr";
    const address = email.trim();

    // Même posture que /api/legacy/invite : on enregistre l'adresse pour la
    // notification de réclamation, on ne transporte ni lien privé ni secret.
    registerNotificationEmail(auth.owner, address);

    console.log("[legacy/claim-invite] Notification address registered");

    return NextResponse.json({
      ok: true,
      notifyOnClaimReady: true,
      message: isFr ?
      "Adresse enregistrée : vous recevrez un email le jour où l'héritage devient réclamable. Rien d'autre n'est attendu de votre part, et aucun lien privé ne vous sera envoyé par email." :
      "Address registered: you will receive an email on the day the legacy becomes claimable. Nothing else is expected from you, and no private link will be sent to you by email."
    });
  } catch (error: any) {
    console.error("[legacy/claim-invite] Error:", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}

export async function GET(req: Request) {
  const ip = getClientIp(req.headers);
  const rl = await checkRateLimit(`legacy-claim-invite-get:${ip}`, { max: 30, windowMs: 60_000 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterMs, "legacy/claim-invite");
  const { searchParams } = new URL(req.url);
  const owner = searchParams.get("owner");

  if (!owner || !isAddress(owner)) {
    return NextResponse.json({ error: "Invalid owner address" }, { status: 400 });
  }

  const contractAddress = process.env.NEXT_PUBLIC_LEGACY_CONTRACT_ADDRESS;
  if (!contractAddress) {
    return NextResponse.json({ active: false, claimed: false });
  }

  try {
    const { createPublicClient, http } = await import("viem");
    const { base } = await import("viem/chains");
    const client = createPublicClient({ chain: base, transport: http() });
    const result = await client.readContract({
      address: contractAddress as `0x${string}`,
      abi: [{
        name: "getLegacy", type: "function", stateMutability: "view",
        inputs: [{ name: "legacyOwner", type: "address" }],
        outputs: [
        { name: "envelopeCid", type: "string" },
        { name: "delaySeconds", type: "uint256" },
        { name: "gracePeriodSeconds", type: "uint256" },
        { name: "lastHeartbeat", type: "uint256" },
        { name: "registeredAt", type: "uint256" },
        { name: "active", type: "bool" },
        { name: "claimed", type: "bool" },
        { name: "claimedBy", type: "address" },
        { name: "beneficiaryCount", type: "uint256" }]

      }] as const,
      functionName: "getLegacy",
      args: [owner as `0x${string}`]
    });
    const [,,,,, active, claimed] = result;
    return NextResponse.json({ active: !!active, claimed: !!claimed });
  } catch {
    // Le statut est inconnu : on ne prétend ni actif ni inactif.
    return NextResponse.json({ unavailable: true }, { status: 503 });
  }
}
