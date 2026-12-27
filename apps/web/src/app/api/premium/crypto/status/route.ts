import { NextRequest, NextResponse } from "next/server";
import { constantTimeEqual } from "@/lib/constantTimeEqual";
import { getCryptoOrdersStore, persistCryptoOrdersStore } from "../store";
import { getLicenseKeysStore, persistLicenseKeysStore } from "../../store";
import { amountToUnits } from "@/lib/crypto/amountToUnits";
import { generateLicenseKey } from "@/lib/licenseKey";
import { createPublicClient, http, parseAbi } from "viem";
import { mainnet, polygon, base, arbitrum, optimism } from "viem/chains";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";

export async function GET(request: NextRequest) {
  const ip = getClientIp(request.headers);
  const rl = await checkRateLimit(ip, { max: 30, windowMs: 60_000 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterMs, "crypto/status");
  const orderId = request.nextUrl.searchParams.get("orderId");
  if (!orderId) return NextResponse.json({ error: "Missing orderId" }, { status: 400 });

  const orderStore = getCryptoOrdersStore();
  const order = orderStore.get(orderId);

  if (!order) return NextResponse.json({ error: "Order not found" }, { status: 404 });

  // The orderId alone is not proof of ownership: it travels in URLs and logs. Orders
  // created before claimSecret existed have none, and stay readable by orderId only.
  if (order.claimSecret) {
    const provided = request.headers.get("x-order-secret") ?? "";
    if (!constantTimeEqual(provided, order.claimSecret)) {
      return NextResponse.json({ error: "Order secret required" }, { status: 403 });
    }
  }


  if (order.status !== "pending") {
    return NextResponse.json({ status: order.status, licenseKey: order.licenseKey });
  }


  if (new Date() > new Date(order.expiresAt)) {
    order.status = "expired";
    persistCryptoOrdersStore();
    return NextResponse.json({ status: "expired" });
  }

  try {
    let isPaid = false;


    if (order.currency === "ETH") {
      const client = createPublicClient({ chain: mainnet, transport: http() });
      const balance = await client.getBalance({ address: order.address as `0x${string}` });

      const targetWei = amountToUnits(order.amount, 18);
      if (balance >= targetWei) isPaid = true;
    } else

    if (order.currency === "USDC") {
      const usdcAbi = parseAbi(["function balanceOf(address) view returns (uint256)"]);
      const targetUnits = amountToUnits(order.amount, 6);

      const networks = [
      { chain: polygon, rpc: http(), address: "0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359" },
      { chain: arbitrum, rpc: http(), address: "0xaf88d065e77c8cC2239327C5EDb3A432268e5831" },
      { chain: base, rpc: http(), address: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913" },
      { chain: optimism, rpc: http(), address: "0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85" },
      { chain: mainnet, rpc: http(), address: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48" }];


      for (const net of networks) {
        try {
          const client = createPublicClient({ chain: net.chain, transport: net.rpc });
          const balance = await client.readContract({
            address: net.address as `0x${string}`,
            abi: usdcAbi,
            functionName: "balanceOf",
            args: [order.address as `0x${string}`]
          });
          if (balance as bigint >= targetUnits) {
            isPaid = true;
            break;
          }
        } catch (e) {

        }
      }
    } else

    if (order.currency === "BTC") {
      try {
        const res = await fetch(`https://mempool.space/api/address/${order.address}`);
        if (res.ok) {
          const data = await res.json();
          const receivedSats =
          (data.chain_stats?.funded_txo_sum || 0) + (
          data.mempool_stats?.funded_txo_sum || 0);

          // Parsed exactly, then turned into a number: sats stay far below 2^53.
          const targetSats = Number(amountToUnits(order.amount, 8));
          if (receivedSats >= targetSats) {
            isPaid = true;
          }
        }
      } catch (e) {

      }
    } else

    if (order.currency === "SOL") {
      try {
        const res = await fetch("https://api.mainnet-beta.solana.com", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            jsonrpc: "2.0",
            id: 1,
            method: "getBalance",
            params: [order.address]
          })
        });
        if (res.ok) {
          const data = await res.json();
          const balanceLamports = data.result?.value || 0;
          // Parsed exactly, then turned into a number: lamports stay far below 2^53.
          const targetLamports = Number(amountToUnits(order.amount, 9));

          if (balanceLamports >= targetLamports) {
            isPaid = true;
          }
        }
      } catch (e) {

      }
    }


    if (isPaid) {
      order.status = "paid";


      const licenseKey = generateLicenseKey();
      order.licenseKey = licenseKey;

      const licenseStore = getLicenseKeysStore();
      licenseStore.set(licenseKey, {
        premiumUntil: "2099-12-31T23:59:59.999Z",
        email: "crypto-anonymous",
        tier: "ultimate",
        billing: "year",
        createdAt: new Date().toISOString()
      });

      persistLicenseKeysStore();
      persistCryptoOrdersStore();

      return NextResponse.json({ status: "paid", licenseKey });
    }

    return NextResponse.json({ status: "pending" });
  } catch (error) {
    console.error("[Crypto Status] Error:", error);
    return NextResponse.json({ error: "Failed to check status" }, { status: 500 });
  }
}