"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { LandingHeader } from "@/components/landing/LandingHeader";
import { Logo } from "@/components/Logo";
import { Crown, Check, Mail, Cloud, ArrowRight } from "lucide-react";
import { useLocale } from "@/context/LocaleContext";
import { getAppOrigin } from "@/lib/siteHost";

const cardBase = {
  borderRadius: "1rem",
  border: "1px solid var(--vk-border)",
  background: "var(--vk-bg)",
  boxShadow: "0 20px 48px rgba(0,0,0,0.35)",
} as const;

const accentBorder = "var(--vk-border)";

export default function PremiumClient() {
  const { t, locale } = useLocale();
  const [email, setEmail] = useState("");
  const [billing, setBilling] = useState<"year" | "month">("month");
  const [selectedPlan, setSelectedPlan] = useState<
    "premium" | "pro" | "ultimate"
  >("premium");
  const [showCheckout, setShowCheckout] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [canceled, setCanceled] = useState(false);

  const openCheckout = (plan: "premium" | "pro" | "ultimate") => {
    setSelectedPlan(plan);
    setError(null);
    setShowCheckout(true);
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setSuccess(params.get("success") === "true");
    setCanceled(params.get("canceled") === "true");
  }, []);

  const handleCheckout = async () => {
    if (!email.trim()) {
      setError(t("premiumPage.emailRequired"));
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/premium/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          billing,
          plan: selectedPlan,
          locale,
          successUrl: `${window.location.origin}/premium?success=true`,
          cancelUrl: `${window.location.origin}/premium?canceled=true`,
        }),
      });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok) {
        setError(data.error || t("premiumPage.paymentError"));
        return;
      }
      if (data.url) window.location.href = data.url;
      else setError(t("premiumPage.serverError"));
    } catch (e) {
      setError(e instanceof Error ? e.message : t("premiumPage.networkError"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <main id="main-content" tabIndex={-1}
      className="min-h-[100dvh] relative antialiased"
      style={{ backgroundColor: "var(--vk-bg)", color: "var(--vk-text)" }}
    >
      <div className="relative z-10">
        <LandingHeader vaultAppOrigin={getAppOrigin() || undefined} />

        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-12 sm:py-20 pb-24">
          <div className="relative text-center mb-12 sm:mb-16">
            <div className="flex justify-center">
              <Logo
                size={64}
                className="rounded-2xl shadow-2xl shadow-black/50 ring-1 ring-white/[0.06]"
              />
            </div>
            <h1
              className="mt-6 mb-3 text-3xl sm:text-4xl font-bold tracking-tight"
              style={{ color: "var(--vk-text)" }}
            >
              {t("premiumPage.title")}
            </h1>
            <p
              className="text-base sm:text-lg max-w-xl mx-auto leading-relaxed"
              style={{ color: "var(--vk-text-muted)" }}
            >
              {t("premiumPage.subtitle")}
            </p>
          </div>

          {success ? (
            <div
              className="rounded-2xl p-8 sm:p-10 text-center max-w-2xl mx-auto"
              style={{
                ...cardBase,
                border: "1px solid rgba(34, 197, 94, 0.35)",
              }}
            >
              <div
                className="w-16 h-16 rounded-2xl mx-auto mb-5 flex items-center justify-center"
                style={{
                  background: "rgba(34, 197, 94, 0.15)",
                  color: "#86efac",
                }}
              >
                <Check className="w-9 h-9" strokeWidth={2.5} />
              </div>
              <h2
                className="text-xl font-semibold"
                style={{ color: "var(--vk-text)" }}
              >
                {t("premiumPage.successTitle")}
              </h2>
              <p
                className="mt-3 text-sm sm:text-base leading-relaxed"
                style={{ color: "var(--vk-text-muted)" }}
              >
                {t("premiumPage.successMessage")}
              </p>
              <p
                className="mt-4 text-xs sm:text-sm"
                style={{ color: "var(--vk-text-muted)" }}
              >
                {t("premiumPage.successSpam")}
              </p>
              <Link
                href="/download"
                className="inline-flex items-center justify-center mt-8 h-12 px-8 rounded-xl text-base font-semibold transition-all hover:opacity-95"
                style={{
                  background: "var(--vk-accent-solid)",
                  color: "#fff",
                  boxShadow: "0 4px 16px var(--vk-accent-glow)",
                }}
              >
                {t("premiumPage.activateKey")}
              </Link>
            </div>
          ) : canceled ? (
            <div
              className="rounded-2xl p-8 sm:p-10 text-center max-w-2xl mx-auto"
              style={cardBase}
            >
              <p style={{ color: "var(--vk-text-muted)" }}>
                {t("premiumPage.canceled")}
              </p>
              <Link
                href="/premium"
                className="inline-flex items-center justify-center mt-6 h-11 px-6 rounded-xl text-sm font-medium border transition-all hover:opacity-90"
                style={{
                  borderColor: "var(--vk-border)",
                  color: "var(--vk-text)",
                  background: "transparent",
                }}
              >
                {t("premiumPage.retry")}
              </Link>
            </div>
          ) : (
            <>
              <div className="flex justify-center mb-6">
                <div
                  className="inline-flex rounded-xl p-1"
                  style={{
                    background: "var(--vk-bg-subtle)",
                    border: "1px solid var(--vk-border)",
                  }}
                >
                  {(["month", "year"] as const).map((b) => (
                    <button
                      key={b}
                      onClick={() => setBilling(b)}
                      className="px-5 py-2 rounded-lg text-sm font-semibold transition-all"
                      style={{
                        background:
                          billing === b ? "var(--vk-accent)" : "transparent",
                        color: billing === b ? "#fff" : "var(--vk-text-muted)",
                      }}
                    >
                      {b === "month"
                        ? t("premiumPage.billingMonthly")
                        : t("premiumPage.billingYearly")}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5 mb-4">
                {}
                <div
                  className="rounded-2xl p-6 flex flex-col"
                  style={{ ...cardBase }}
                >
                  <div className="flex items-center gap-2 mb-3">
                    <Crown
                      className="w-5 h-5"
                      style={{ color: "var(--vk-accent)" }}
                    />
                    <span
                      className="text-sm font-bold"
                      style={{ color: "var(--vk-accent)" }}
                    >
                      {t("premiumPage.planPremium")}
                    </span>
                  </div>
                  <div className="mb-1">
                    <span
                      className="text-2xl font-bold font-mono"
                      style={{ color: "var(--vk-text)" }}
                    >
                      {billing === "year"
                        ? t("premiumPage.planPremiumPriceYearly")
                        : t("premiumPage.planPremiumPrice")}
                    </span>
                  </div>
                  <ul
                    className="mt-4 space-y-2 text-xs flex-1 leading-relaxed"
                    style={{ color: "var(--vk-text-muted)" }}
                  >
                    <li className="flex items-start gap-2">
                      <Check
                        className="w-3.5 h-3.5 shrink-0 mt-0.5"
                        style={{ color: "var(--vk-accent)" }}
                      />{" "}
                      {t("premiumPage.cardPremB1")}
                    </li>
                    <li className="flex items-start gap-2">
                      <Check
                        className="w-3.5 h-3.5 shrink-0 mt-0.5"
                        style={{ color: "var(--vk-accent)" }}
                      />{" "}
                      {t("premiumPage.cardPremB2")}
                    </li>
                  </ul>
                  <button
                    onClick={() => openCheckout("premium")}
                    className="mt-5 w-full py-3 rounded-xl text-sm font-bold transition-all hover:opacity-90 active:scale-[0.98]"
                    style={{
                      background: "var(--vk-accent-solid)",
                      color: "#fff",
                      boxShadow: "0 4px 16px var(--vk-accent-glow)",
                    }}
                  >
                    {t("premiumPage.getStarted")}
                  </button>
                </div>

                {}
                <div
                  className="rounded-2xl p-6 flex flex-col"
                  style={{ ...cardBase }}
                >
                  <div className="flex items-center gap-2 mb-3">
                    <Cloud
                      className="w-5 h-5"
                      style={{ color: "var(--vk-text-muted)" }}
                    />
                    <span
                      className="text-sm font-bold"
                      style={{ color: "var(--vk-text)" }}
                    >
                      {t("premiumPage.planPro")}
                    </span>
                  </div>
                  <div className="mb-1">
                    <span
                      className="text-2xl font-bold font-mono"
                      style={{ color: "var(--vk-text)" }}
                    >
                      {billing === "year"
                        ? t("premiumPage.planProPriceYearly")
                        : t("premiumPage.planProPrice")}
                    </span>
                  </div>
                  <ul
                    className="mt-4 space-y-2 text-xs flex-1 leading-relaxed"
                    style={{ color: "var(--vk-text-muted)" }}
                  >
                    <li className="flex items-start gap-2">
                      <Check
                        className="w-3.5 h-3.5 shrink-0 mt-0.5"
                        style={{ color: "var(--vk-accent)" }}
                      />{" "}
                      {t("premiumPage.cardProB1")}
                    </li>
                    <li className="flex items-start gap-2">
                      <Check
                        className="w-3.5 h-3.5 shrink-0 mt-0.5"
                        style={{ color: "var(--vk-accent)" }}
                      />{" "}
                      {t("premiumPage.cardProB2")}
                    </li>
                  </ul>
                  <button
                    onClick={() => openCheckout("pro")}
                    className="mt-5 w-full py-3 rounded-xl text-sm font-bold transition-all hover:opacity-90 active:scale-[0.98] border"
                    style={{
                      borderColor: "var(--vk-border)",
                      color: "var(--vk-text)",
                      background: "transparent",
                    }}
                  >
                    {t("premiumPage.getStarted")}
                  </button>
                </div>

                {}
                <div
                  className="rounded-2xl p-6 flex flex-col relative"
                  style={{ ...cardBase, border: "1px solid var(--vk-accent)" }}
                >
                  <div className="absolute top-3 right-3">
                    <span
                      className="font-mono text-[10px] px-2 py-0.5 rounded-full"
                      style={{
                        background: "var(--vk-bg-subtle)",
                        color: "var(--vk-accent)",
                        border: "1px solid var(--vk-accent)",
                      }}
                    >
                      {t("premiumPage.ultimateSaving")}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 mb-3">
                    <Crown
                      className="w-5 h-5"
                      style={{ color: "var(--vk-accent)" }}
                    />
                    <span
                      className="text-sm font-bold"
                      style={{ color: "var(--vk-accent)" }}
                    >
                      {t("premiumPage.planUltimate")}
                    </span>
                  </div>
                  <div className="mb-1">
                    <span
                      className="text-2xl font-bold font-mono"
                      style={{ color: "var(--vk-text)" }}
                    >
                      {billing === "year"
                        ? t("premiumPage.planUltimatePriceYearly")
                        : t("premiumPage.planUltimatePrice")}
                    </span>
                  </div>
                  <p
                    className="text-xs mb-3"
                    style={{ color: "var(--vk-text-muted)" }}
                  >
                    {t("premiumPage.planUltimateIncludes")}
                  </p>
                  <ul
                    className="mt-2 space-y-2 text-xs flex-1 leading-relaxed"
                    style={{ color: "var(--vk-text-muted)" }}
                  >
                    <li className="flex items-start gap-2">
                      <Check
                        className="w-3.5 h-3.5 shrink-0 mt-0.5"
                        style={{ color: "var(--vk-accent)" }}
                      />{" "}
                      {t("premiumPage.cardUltB1")}
                    </li>
                    <li className="flex items-start gap-2">
                      <Check
                        className="w-3.5 h-3.5 shrink-0 mt-0.5"
                        style={{ color: "var(--vk-accent)" }}
                      />{" "}
                      {t("premiumPage.cardUltB2")}
                    </li>
                  </ul>
                  <button
                    onClick={() => openCheckout("ultimate")}
                    className="mt-5 w-full py-3 rounded-xl text-sm font-bold transition-all hover:opacity-90 active:scale-[0.98]"
                    style={{
                      background: "var(--vk-accent-solid)",
                      color: "#fff",
                      boxShadow: "0 4px 16px var(--vk-accent-glow)",
                    }}
                  >
                    {t("premiumPage.getStarted")}
                  </button>
                </div>

                {}
                <div
                  className="rounded-2xl p-6 flex flex-col relative"
                  style={{ ...cardBase }}
                >
                  <div className="absolute top-3 right-3">
                    <span
                      className="font-mono text-[10px] px-2 py-0.5 rounded-full"
                      style={{
                        background: "var(--vk-bg-subtle)",
                        color: "var(--vk-text-muted)",
                        border: "1px solid var(--vk-border)",
                      }}
                    >
                      {t("premiumPage.cardAnonymous")}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 mb-3">
                    <Logo size={20} />
                    <span
                      className="text-sm font-bold"
                      style={{ color: "var(--vk-text)" }}
                    >
                      {t("premiumPage.cryptoLifetime").toUpperCase()}
                    </span>
                  </div>
                  <div className="mb-1">
                    <span
                      className="text-2xl font-bold font-mono"
                      style={{ color: "var(--vk-text)" }}
                    >
                      299€
                    </span>
                  </div>
                  <p
                    className="text-xs mb-3"
                    style={{ color: "var(--vk-text-muted)" }}
                  >
                    {t("premiumPage.cardOneTime")}
                  </p>
                  <ul
                    className="mt-2 space-y-2 text-xs flex-1 leading-relaxed"
                    style={{ color: "var(--vk-text-muted)" }}
                  >
                    <li className="flex items-start gap-2">
                      <Check
                        className="w-3.5 h-3.5 shrink-0 mt-0.5"
                        style={{ color: "var(--vk-accent)" }}
                      />{" "}
                      {t("premiumPage.cardLifeB1")}
                    </li>
                    <li className="flex items-start gap-2">
                      <Check
                        className="w-3.5 h-3.5 shrink-0 mt-0.5"
                        style={{ color: "var(--vk-accent)" }}
                      />{" "}
                      {t("premiumPage.cardLifeB2")}
                    </li>
                    <li className="flex items-start gap-2">
                      <Check
                        className="w-3.5 h-3.5 shrink-0 mt-0.5"
                        style={{ color: "var(--vk-accent)" }}
                      />{" "}
                      {t("premiumPage.cardLifeB3")}
                    </li>
                  </ul>
                  <Link
                    href="/premium/checkout/crypto"
                    className="mt-5 w-full py-3 rounded-xl text-sm font-bold transition-all hover:opacity-90 active:scale-[0.98] text-center flex items-center justify-center gap-2"
                    style={{
                      background: "var(--vk-accent-solid)",
                      color: "#fff",
                      boxShadow: "0 4px 16px var(--vk-accent-glow)",
                    }}
                  >
                    {t("premiumPage.cryptoTitle")}
                  </Link>
                </div>
              </div>

              <p
                className="text-xs mt-3 mb-10 text-right"
                style={{ color: "var(--vk-text-muted)", opacity: 0.5 }}
              >
                {t("premiumPage.fairUse")}
              </p>

              <Link
                href={locale === "fr" ? "/fr/pricing" : "/pricing"}
                className="flex items-center justify-center gap-2 w-full py-4 rounded-2xl mb-10 text-sm font-semibold border transition-all hover:opacity-90"
                style={{
                  borderColor: "var(--vk-border)",
                  color: "var(--vk-text)",
                  background: "var(--vk-bg-subtle)",
                }}
              >
                {t("premiumPage.comparePlans")}{" "}
                <ArrowRight className="w-4 h-4" />
              </Link>

              {}
              {showCheckout && (
                <div
                  className="fixed inset-0 z-50 flex items-center justify-center p-4"
                  onClick={() => !loading && setShowCheckout(false)}
                >
                  <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" />
                  <div
                    className="relative w-full max-w-md rounded-2xl p-6 sm:p-8"
                    onClick={(e) => e.stopPropagation()}
                    style={{
                      border: `1px solid ${accentBorder}`,
                      background: "var(--vk-bg)",
                      boxShadow: "0 20px 48px rgba(0,0,0,0.5)",
                    }}
                  >
                    <button
                      onClick={() => setShowCheckout(false)}
                      className="absolute top-4 right-4 p-1 rounded-lg hover:bg-white/10 transition-colors"
                      style={{ color: "var(--vk-text-muted)" }}
                    >
                      <svg
                        width="18"
                        height="18"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                      >
                        <path d="M18 6L6 18M6 6l12 12" />
                      </svg>
                    </button>
                    <h2
                      className="text-lg font-semibold mb-1"
                      style={{ color: "var(--vk-text)" }}
                    >
                      {selectedPlan === "premium"
                        ? t("premiumPage.planPremium")
                        : selectedPlan === "pro"
                          ? t("premiumPage.planPro")
                          : t("premiumPage.planUltimate")}
                    </h2>
                    <p
                      className="text-sm mb-6"
                      style={{ color: "var(--vk-text-muted)" }}
                    >
                      {t("premiumPage.licenceDesc")}
                    </p>
                    <div className="space-y-4">
                      <label
                        className="flex items-center gap-2 text-sm font-medium"
                        style={{ color: "var(--vk-text)" }}
                      >
                        <Mail
                          className="w-4 h-4 shrink-0"
                          strokeWidth={2}
                          style={{ color: "var(--vk-accent)" }}
                        />
                        {t("premiumPage.emailLabel")}
                      </label>
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder={t("premiumPage.emailPlaceholder")}
                        className="h-12 rounded-xl text-base px-4 w-full"
                        style={{
                          borderColor: "var(--vk-border)",
                          background: "var(--vk-bg-subtle)",
                          color: "var(--vk-text)",
                        }}
                        disabled={loading}
                      />

                      {error && (
                        <p className="text-sm font-medium text-vk-accent">
                          {error}
                        </p>
                      )}
                      <button
                        type="button"
                        onClick={handleCheckout}
                        disabled={loading}
                        className="w-full h-12 rounded-xl text-base font-semibold border-0 transition-all hover:opacity-[0.96] active:scale-[0.99] disabled:opacity-50"
                        style={{
                          background: "var(--vk-accent-solid)",
                          color: "#fff",
                          boxShadow: "0 6px 20px var(--vk-accent-glow)",
                        }}
                      >
                        {loading
                          ? t("premiumPage.redirecting")
                          : t("premiumPage.buyBtn")}
                      </button>
                    </div>
                    <p
                      className="mt-4 text-xs text-center leading-relaxed"
                      style={{ color: "var(--vk-text-muted)" }}
                    >
                      {t("premiumPage.paymentNote")}
                    </p>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </main>
  );
}
