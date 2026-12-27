import { NextRequest, NextResponse } from "next/server";
import { fetchFromStorage, normalizeVaultLocation, setIpfsGateways } from "@vaultkeepr/ipfs";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";

const PUBLIC_GATEWAYS = [
  "https://ipfs.io/ipfs",
  "https://dweb.link/ipfs",
  "https://w3s.link/ipfs"
];

function localGatewayFromApiUrl(): string | null {
  const apiUrl = process.env.IPFS_API_URL || "http://127.0.0.1:5001";
  try {
    const url = new URL(apiUrl);
    if (url.hostname === "127.0.0.1" || url.hostname === "localhost") {
      const port = url.port === "5001" || !url.port ? "8080" : url.port;
      return `${url.protocol}//${url.hostname}:${port}/ipfs`;
    }
  } catch {}
  return null;
}

const localGateway = localGatewayFromApiUrl();
setIpfsGateways([...(localGateway ? [localGateway] : []), ...PUBLIC_GATEWAYS]);

export async function GET(request: NextRequest) {
  const rl = await checkRateLimit(`storage-get:${getClientIp(request.headers)}`, { max: 30, windowMs: 60_000 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterMs);

  let id = "";
  try {
    id = normalizeVaultLocation(request.nextUrl.searchParams.get("id") || "");
  } catch {
    return NextResponse.json({ error: "Identifiant de stockage requis" }, { status: 400 });
  }

  try {
    const content = await fetchFromStorage(id);
    return new NextResponse(content, {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store"
      }
    });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "storage-fetch-failed" },
      { status: 502 }
    );
  }
}
