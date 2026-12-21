import { NextResponse } from "next/server";
import { getNotificationEmails, removeNotificationEmail } from "../emails/store";
import { markNotified, readScanCursor, shouldNotify, writeScanCursor } from "./state";
import { createPublicClient, http, type Address } from "viem";
import { base } from "viem/chains";
import { logger } from "@vaultkeepr/logger";

const CRON_SECRET = process.env.CRON_SECRET || "";
const CONTRACT_ADDRESS = process.env.NEXT_PUBLIC_LEGACY_CONTRACT_ADDRESS as Address;
// Public Base RPC caps eth_getLogs at 2,000 blocks; a custom RPC (CRYPTO_RPC_BASE)
// allows wider ranges but the chunked cursor below works with either.
const RPC_URL = process.env.CRYPTO_RPC_BASE || process.env.NEXT_PUBLIC_CRYPTO_RPC_BASE || "";
const CHUNK_SIZE = BigInt(2000);
const MAX_CHUNKS_PER_RUN = BigInt(150);
const FIRST_RUN_LOOKBACK = BigInt(200000);

const LEGACY_ABI = [
{
  name: "getLegacy",
  type: "function",
  stateMutability: "view",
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

},
{
  name: "isClaimable",
  type: "function",
  stateMutability: "view",
  inputs: [{ name: "legacyOwner", type: "address" }],
  outputs: [{ name: "", type: "bool" }]
},
{
  type: "event",
  name: "LegacyRegistered",
  inputs: [{ name: "owner", type: "address", indexed: true }]
}] as
const;

function getClient() {
  return createPublicClient({ chain: base, transport: http(RPC_URL || undefined) });
}

export async function GET(req: Request) {

  const authHeader = req.headers.get("authorization");
  if (!CRON_SECRET || authHeader !== `Bearer ${CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!CONTRACT_ADDRESS) {
    return NextResponse.json({ error: "Contract not configured" }, { status: 500 });
  }

  try {
    const client = getClient();
    const latest = await client.getBlockNumber();
    const saved = BigInt(readScanCursor());
    const from = saved > BigInt(0) && saved < latest
      ? saved + BigInt(1)
      : latest - FIRST_RUN_LOOKBACK > BigInt(0)
        ? latest - FIRST_RUN_LOOKBACK
        : BigInt(1);

    const owners = new Set<string>();
    let scannedTo = from - BigInt(1);
    let chunks = 0;
    let scanFailed = false;

    while (scannedTo < latest && chunks < MAX_CHUNKS_PER_RUN) {
      const start = scannedTo + BigInt(1);
      const end = start + CHUNK_SIZE - BigInt(1) > latest ? latest : start + CHUNK_SIZE - BigInt(1);
      let logs;
      try {
        logs = await client.getLogs({
          address: CONTRACT_ADDRESS,
          event: {
            type: "event",
            name: "LegacyRegistered",
            inputs: [{ name: "owner", type: "address", indexed: true }]
          },
          fromBlock: start,
          toBlock: end
        });
      } catch (firstError) {
        try {
          logs = await client.getLogs({
            address: CONTRACT_ADDRESS,
            event: {
              type: "event",
              name: "LegacyRegistered",
              inputs: [{ name: "owner", type: "address", indexed: true }]
            },
            fromBlock: start,
            toBlock: end
          });
        } catch (e) {
          console.error(`[check-expiry] getLogs ${start}-${end} failed twice, stopping run:`, (e as Error).message?.slice(0, 200));
          scanFailed = true;
          break;
        }
      }
      for (const log of logs) {
        if (log.args.owner) owners.add(log.args.owner as string);
      }
      scannedTo = end;
      chunks++;
    }

    if (!scanFailed && scannedTo > BigInt(0)) {
      writeScanCursor(Number(scannedTo));
    }

    const results: Array<{
      owner: string;
      claimable: boolean;
      active: boolean;
      notified: boolean;
    }> = [];

    for (const owner of owners) {
      try {
        const [legacy, claimable] = await Promise.all([
        client.readContract({
          address: CONTRACT_ADDRESS,
          abi: LEGACY_ABI,
          functionName: "getLegacy",
          args: [owner as Address]
        }),
        client.readContract({
          address: CONTRACT_ADDRESS,
          abi: LEGACY_ABI,
          functionName: "isClaimable",
          args: [owner as Address]
        })]
        );

        const [,,,,, active, claimed] = legacy;

        if (!active || claimed) {
          results.push({ owner, claimable: false, active: !!active, notified: false });
          continue;
        }

        if (claimable) {

          let notified = false;
          if (shouldNotify(owner)) {
            try {
              notified = await notifyBeneficiaries(owner);
              if (notified) markNotified(owner);
            } catch (e) {
              console.error(`[check-expiry] Failed to notify for ${owner}:`, e);
            }
          }
          results.push({ owner, claimable: true, active: true, notified });
        } else {
          results.push({ owner, claimable: false, active: true, notified: false });
        }
      } catch (e) {
        console.error(`[check-expiry] Error checking ${owner}:`, e);
      }
    }

    const expired = results.filter((r) => r.claimable);
    return NextResponse.json({
      checked: owners.size,
      expired: expired.length,
      scanned: {
        from: Number(from),
        to: Number(scannedTo),
        chunks,
        failed: scanFailed
      },
      results
    });
  } catch (error: any) {
    console.error("[check-expiry] Error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

async function notifyBeneficiaries(ownerAddress: string): Promise<boolean> {
  const origin = process.env.NEXT_PUBLIC_APP_URL || "https://app.vaultkeepr.xyz";
  const cronSecret = process.env.LEGACY_CRON_SECRET || process.env.CRON_SECRET;
  const emails = getNotificationEmails(ownerAddress);
  if (emails.length === 0) return false;
  let sent = false;
  for (const email of emails) {
    try {
      const res = await fetch(`${origin}/api/legacy/notify`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(cronSecret ? { Authorization: `Bearer ${cronSecret}` } : {})
        },
        body: JSON.stringify({
          ownerAddress,
          email,
          type: "claim_ready",
          locale: "fr"
        })
      });
      if (res.ok) {
        sent = true;
        // Minimisation : l'adresse n'a plus d'usage après la notification réussie.
        removeNotificationEmail(ownerAddress, email);
      }
    } catch (e) { logger.warn("[web] notification email removal failed:", (e as Error)?.message); }
  }
  return sent;
}
