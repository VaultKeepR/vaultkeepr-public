"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import { ArrowLeft, CheckCircle2, Clock, Copy, Download, ShieldCheck, Tag, X } from "lucide-react";
import { useLocale } from "@/context/LocaleContext";

type Currency = "USDC" | "ETH" | "BTC" | "SOL";

interface CryptoOrder {
  orderId: string;
  address: string;
  amount: string;
  currency: Currency;
  expiresAt: string;
  /** Proves this browser owns the order when polling for the license key. */
  claimSecret?: string;
}

const BASE_PRICE_EUR = 299;

export default function CryptoCheckoutClient() {
  const { t } = useLocale();
  const router = useRouter();

  const [selectedCurrency, setSelectedCurrency] = useState<Currency>("USDC");
  const [order, setOrder] = useState<CryptoOrder | null>(null);
  const [timeLeft, setTimeLeft] = useState<string>("");
  const [status, setStatus] = useState<"selecting" | "pending" | "paid" | "expired">("selecting");
  const [licenseKey, setLicenseKey] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);


  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    discountPercent: number;
    label: string;
  } | null>(null);
  const [couponError, setCouponError] = useState("");
  const [couponLoading, setCouponLoading] = useState(false);

  const finalPrice = appliedCoupon ?
  Math.round(BASE_PRICE_EUR * (1 - appliedCoupon.discountPercent / 100)) :
  BASE_PRICE_EUR;


  const applyCoupon = async () => {
    const code = couponInput.trim();
    if (!code) return;
    setCouponLoading(true);
    setCouponError("");
    try {
      const res = await fetch("/api/premium/crypto/coupon", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code })
      });
      const data = await res.json();
      if (data.valid) {
        setAppliedCoupon({
          code: data.code,
          discountPercent: data.discountPercent,
          label: data.label
        });
        setCouponError("");
      } else {
        setCouponError(data.error || "Invalid coupon code");
        setAppliedCoupon(null);
      }
    } catch {
      setCouponError("Failed to validate coupon");
    } finally {
      setCouponLoading(false);
    }
  };

  const removeCoupon = () => {
    setAppliedCoupon(null);
    setCouponInput("");
    setCouponError("");
  };


  const generateOrder = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/premium/crypto/order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currency: selectedCurrency,
          ...(appliedCoupon && { couponCode: appliedCoupon.code })
        })
      });
      if (!res.ok) throw new Error("Failed to generate order");
      const data = await res.json();
      setOrder(data);
      setStatus("pending");
    } catch (e) {
      console.error(e);
      alert("Failed to connect to payment server. Please try again.");
    } finally {
      setLoading(false);
    }
  };


  useEffect(() => {
    if (status !== "pending" || !order) return;

    const interval = setInterval(() => {
      const now = new Date().getTime();
      const expiry = new Date(order.expiresAt).getTime();
      const diff = expiry - now;

      if (diff <= 0) {
        setStatus("expired");
        setTimeLeft("00:00");
        clearInterval(interval);
        return;
      }

      const h = Math.floor(diff / (1000 * 60 * 60));
      const m = Math.floor(diff % (1000 * 60 * 60) / (1000 * 60));
      const s = Math.floor(diff % (1000 * 60) / 1000);

      if (h > 0) {
        setTimeLeft(`${h}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`);
      } else {
        setTimeLeft(`${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`);
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [status, order]);


  useEffect(() => {
    if (status !== "pending" || !order) return;

    const poll = setInterval(async () => {
      try {
        const res = await fetch(`/api/premium/crypto/status?orderId=${order.orderId}`, {
          headers: order.claimSecret ? { "x-order-secret": order.claimSecret } : undefined
        });
        if (!res.ok) return;
        const data = await res.json();

        if (data.status === "paid" && data.licenseKey) {
          setStatus("paid");
          setLicenseKey(data.licenseKey);
          clearInterval(poll);
        } else if (data.status === "expired") {
          setStatus("expired");
          clearInterval(poll);
        }
      } catch (e) {
        console.error("Polling error:", e);
      }
    }, 5000);

    return () => clearInterval(poll);
  }, [status, order]);

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
  };

  const downloadLicense = () => {
    if (!licenseKey) return;
    const element = document.createElement("a");
    const file = new Blob([`VaultKeepR Lifetime License\n\nKey: ${licenseKey}\n\nKeep this key safe. You can use it to activate VaultKeepR Premium on any device.`], { type: 'text/plain' });
    element.href = URL.createObjectURL(file);
    element.download = "VaultKeepR_Lifetime_License.txt";
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
  };

  return (
    <div className="min-h-screen bg-[#0a0505] text-white flex flex-col pt-12 pb-24 px-4 font-sans selection:bg-vk-accent/30">
      <div className="max-w-2xl mx-auto w-full flex-1 flex flex-col">
        {}
        <div className="flex items-center gap-4 mb-8">
          <button
            onClick={() => router.back()}
            className="p-2 rounded-full hover:bg-white/5 transition-colors">

            <ArrowLeft className="w-5 h-5 text-vk-muted" />
          </button>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Lifetime License</h1>
            <p className="text-sm text-vk-muted">Anonymous Crypto Checkout</p>
          </div>
        </div>

        <div className="flex-1 bg-[#120a0a] border border-red-900/20 rounded-3xl p-6 md:p-8 shadow-2xl relative overflow-hidden flex flex-col">
          {}
          <div className="absolute -top-40 -right-40 w-80 h-80 bg-vk-accent-hover/10 rounded-full blur-[100px] pointer-events-none" />

          {status === "selecting" &&
          <div className="flex-1 flex flex-col justify-center animate-in fade-in slide-in-from-bottom-4 duration-500">
              <div className="text-center mb-10">
                <ShieldCheck className="w-12 h-12 text-vk-accent mx-auto mb-4" />
                <h2 className="text-2xl font-bold mb-2">Select Currency</h2>
                <p className="text-vk-muted text-sm">No email required. One-time payment for lifetime access.</p>
              </div>

              <div className="space-y-3 mb-10">
                {[
              { id: "USDC", name: "USDC", desc: "Multi-EVM (Polygon, Arbitrum, Base, ETH...)" },
              { id: "ETH", name: "Ethereum", desc: "Native ETH on Ethereum Network" },
              { id: "BTC", name: "Bitcoin", desc: "Native BTC" },
              { id: "SOL", name: "Solana", desc: "Native SOL on Solana Network" }].
              map((c) =>
              <div
                key={c.id}
                onClick={() => setSelectedCurrency(c.id as Currency)}
                className={`p-4 rounded-xl border cursor-pointer transition-all ${
                selectedCurrency === c.id ?
                "border-vk-accent bg-vk-accent/10" :
                "border-white/10 hover:border-white/20 bg-black/20"}`
                }>

                    <div className="flex justify-between items-center">
                      <div>
                        <div className="font-bold">{c.name}</div>
                        <div className="text-xs text-vk-muted mt-1">{c.desc}</div>
                      </div>
                      <div className={`w-4 h-4 rounded-full border-2 ${
                  selectedCurrency === c.id ? "border-vk-accent bg-vk-accent-solid" : "border-gray-600"}`
                  } />
                    </div>
                  </div>
              )}
              </div>

              {}
              <div className="mb-6">
                {!appliedCoupon ?
              <div className="flex gap-2">
                    <div className="flex-1 relative">
                      <Tag className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-vk-soft" />
                      <input
                    type="text"
                    value={couponInput}
                    onChange={(e) => {setCouponInput(e.target.value);setCouponError("");}}
                    onKeyDown={(e) => e.key === "Enter" && applyCoupon()}
                    placeholder="Coupon code"
                    className="w-full pl-10 pr-4 py-3 rounded-xl bg-black/30 border border-white/10 text-white placeholder-gray-500 text-sm focus:outline-none focus:border-vk-accent/50 transition-colors" />

                    </div>
                    <button
                  onClick={applyCoupon}
                  disabled={couponLoading || !couponInput.trim()}
                  className="px-5 py-3 rounded-xl bg-white/5 border border-white/10 text-sm font-medium text-white hover:bg-white/10 transition-colors disabled:opacity-40">

                      {couponLoading ? "..." : "Apply"}
                    </button>
                  </div> :

              <div className="flex items-center justify-between bg-green-500/10 border border-green-500/30 rounded-xl px-4 py-3">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-green-500" />
                      <span className="text-sm text-green-400 font-medium">
                        {appliedCoupon.code} (-{appliedCoupon.discountPercent}%)
                      </span>
                    </div>
                    <button onClick={removeCoupon} className="p-1 hover:bg-white/10 rounded-lg transition-colors">
                      <X className="w-4 h-4 text-vk-muted" />
                    </button>
                  </div>
              }
                {couponError &&
              <p className="text-xs text-vk-accent mt-2 pl-2">{couponError}</p>
              }
              </div>

              <div className="mt-auto">
                <div className="flex justify-between items-center mb-4 px-2">
                  <span className="text-vk-muted">Total</span>
                  <div className="flex items-center gap-3">
                    {appliedCoupon &&
                  <span className="text-lg text-[var(--vk-text-muted)] line-through">{BASE_PRICE_EUR}€</span>
                  }
                    <span className="text-2xl font-bold">{finalPrice}€</span>
                  </div>
                </div>
                <button
                onClick={generateOrder}
                disabled={loading}
                className="w-full py-4 rounded-xl font-bold text-white transition-all hover:opacity-90 active:scale-[0.98] disabled:opacity-50"
                style={{ background: "linear-gradient(145deg, var(--vk-accent-solid) 0%, #b83a3a 100%)" }}>

                  {loading ? "Generating order..." : "Continue to Payment"}
                </button>
              </div>
            </div>
          }

          {status === "pending" && order &&
          <div className="flex-1 flex flex-col items-center justify-center animate-in fade-in slide-in-from-right-8 duration-500">
              <div className="bg-white p-4 rounded-2xl mb-8">
                <QRCodeSVG
                value={order.currency === "BTC" ? `bitcoin:${order.address}?amount=${order.amount}` : order.address}
                size={200}
                level="H" />

              </div>

              <div className="text-center w-full max-w-sm mb-8 space-y-6">
                <div>
                  <p className="text-vk-muted text-sm mb-1">Amount to send</p>
                  <div className="flex items-center justify-center gap-2">
                    <span className="text-3xl font-bold text-white">{order.amount} {order.currency}</span>
                    <button onClick={() => copyToClipboard(order.amount)} className="p-2 hover:bg-white/10 rounded-lg text-vk-muted transition-colors">
                      <Copy className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="bg-black/40 border border-white/5 rounded-xl p-4">
                  <p className="text-vk-muted text-sm mb-2">{order.currency} Deposit Address</p>
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-mono text-sm break-all text-left text-vk-muted">
                      {order.address}
                    </span>
                    <button onClick={() => copyToClipboard(order.address)} className="p-2 bg-white/5 hover:bg-white/10 rounded-lg text-vk-muted transition-colors shrink-0">
                      <Copy className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {order.currency === "USDC" &&
              <p className="text-xs text-vk-accent/80 font-medium">
                    Send USDC via any supported EVM network (Polygon, Arbitrum, Base, Optimism, Ethereum).
                  </p>
              }
              </div>

              <div className="flex items-center gap-3 text-sm text-vk-muted bg-vk-accent/10 border border-vk-accent/20 px-4 py-2 rounded-full">
                <Clock className="w-4 h-4 text-vk-accent" />
                Awaiting payment... <span className="font-mono font-medium text-vk-accent">{timeLeft}</span>
              </div>
            </div>
          }

          {status === "paid" &&
          <div className="flex-1 flex flex-col items-center justify-center text-center animate-in zoom-in-95 duration-700">
              <div className="w-20 h-20 bg-green-500/20 rounded-full flex items-center justify-center mb-6">
                <CheckCircle2 className="w-10 h-10 text-green-500" />
              </div>
              <h2 className="text-3xl font-bold mb-2">Payment Received</h2>
              <p className="text-vk-muted mb-10">Your lifetime license has been successfully generated.</p>

              <div className="w-full max-w-sm bg-black/40 border border-green-500/30 rounded-2xl p-6 mb-8 relative">
                <p className="text-xs text-green-500 uppercase tracking-widest font-bold mb-3">License Key</p>
                <div className="font-mono text-xl font-bold text-white break-all mb-4">
                  {licenseKey}
                </div>
                <button
                onClick={() => copyToClipboard(licenseKey || "")}
                className="w-full py-2 bg-white/5 hover:bg-white/10 rounded-lg text-sm font-medium transition-colors flex items-center justify-center gap-2">

                  <Copy className="w-4 h-4" /> Copy Key
                </button>
              </div>

              <button
              onClick={downloadLicense}
              className="w-full max-w-sm py-4 rounded-xl font-bold text-white transition-all hover:bg-white/10 border border-white/20 flex items-center justify-center gap-2">

                <Download className="w-5 h-5" />
                Download License (.txt)
              </button>

              <p className="text-xs text-[var(--vk-text-muted)] mt-6 max-w-xs">
                Keep this key safe. You will need it to activate VaultKeepR Premium on your devices.
              </p>
            </div>
          }

          {status === "expired" &&
          <div className="flex-1 flex flex-col items-center justify-center text-center animate-in fade-in duration-500">
              <div className="w-20 h-20 bg-gray-800 rounded-full flex items-center justify-center mb-6">
                <Clock className="w-10 h-10 text-vk-muted" />
              </div>
              <h2 className="text-2xl font-bold mb-2">Session Expired</h2>
              <p className="text-vk-muted mb-8 max-w-xs">This payment session has timed out. Any funds sent to this address after expiration may be lost.</p>
              <button
              onClick={() => setStatus("selecting")}
              className="px-8 py-3 rounded-xl font-bold text-white transition-all border border-white/20 hover:bg-white/10">

                Start Over
              </button>
            </div>
          }
        </div>
      </div>
    </div>);

}
