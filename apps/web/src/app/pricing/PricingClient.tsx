"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, Minus, ArrowRight } from "lucide-react";
import { LandingHeader } from "@/components/landing/LandingHeader";
import { LandingFooter } from "@/components/landing/LandingFooter";

import { getAppOrigin } from "@/lib/siteHost";
import {
  PLANS,
  COMPARE_ROWS,
  QUOTA_ROWS,
  FAQ_EN,
  FAQ_FR,
  formatPrice,
  formatPricePeriod,
  formatPricePeriodFr,
  type Currency,
  type BillingCycle,
  type PlanDefinition,
} from "@/data/pricingPlans";
import { Faq } from "@/components/landing/Faq";

const cardBase = {
  borderRadius: "1rem",
  border: "1px solid var(--vk-border)",
  background: "var(--vk-bg-subtle)",
} as const;

const accentBorder = "rgba(212, 77, 77, 0.45)";

function FeatureIcon({ ok }: { ok: boolean }) {
  return ok ? (
    <Check
      className="w-4 h-4 mx-auto"
      strokeWidth={2.5}
      style={{ color: "var(--vk-accent)" }}
    />
  ) : (
    <Minus
      className="w-4 h-4 mx-auto opacity-30"
      style={{ color: "var(--vk-text-muted)" }}
    />
  );
}

export default function PricingClient({
  locale = "en",
}: {
  locale?: "en" | "fr";
}) {
  const isFr = locale === "fr";
  const [currency, setCurrency] = useState<Currency>("EUR");
  const [billing, setBilling] = useState<BillingCycle>("month");

  const faq = isFr ? FAQ_FR : FAQ_EN;
  const plansToShow = PLANS;

  const getPlanName = (plan: PlanDefinition) =>
    isFr ? plan.labelFr : plan.label;
  const getPlanTagline = (plan: PlanDefinition) =>
    isFr ? plan.taglineFr : plan.tagline;
  const getPlanBadge = (plan: PlanDefinition) =>
    isFr ? plan.badgeFr : plan.badge;

  return (
    <main id="main-content" tabIndex={-1}
      className="min-h-[100dvh] relative antialiased"
      style={{
        backgroundColor: "var(--vk-bg)",
        color: "var(--vk-text)",
      }}
    >
      <div className="relative z-10">
        <LandingHeader vaultAppOrigin={getAppOrigin() || undefined} />

        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-12 sm:py-20 pb-24">
          {}

          {}
          <div className="text-center mb-12 sm:mb-16">
            <h1 className="text-4xl sm:text-5xl md:text-6xl font-black tracking-tight mt-3 mb-6">
              {isFr ? "Gratuit pour toujours." : "Free Forever."}
              <br />
              <span style={{ color: "var(--vk-accent)" }}>
                {isFr ? "Payez uniquement les extras." : "Pay Only for Extras."}
              </span>
            </h1>
            <p
              className="text-base sm:text-lg max-w-2xl mx-auto leading-relaxed"
              style={{ color: "var(--vk-text-muted)" }}
            >
              {isFr
                ? "Toutes les fonctionnalités qui protègent votre sécurité sont gratuites. Premium ajoute la commodité : sauvegarde cloud chiffrée, authentificateur TOTP, récupération Shamir et support prioritaire."
                : "Every feature that protects your security is free. Premium adds convenience: encrypted cloud backup, TOTP authenticator, Shamir recovery, and priority support. No paywalls on core privacy."}
            </p>
          </div>

          {}
          <div className="flex flex-col sm:flex-row justify-center items-center gap-4 mb-10">
            {}
            <div
              className="inline-flex rounded-xl p-1"
              style={{
                background: "var(--vk-bg-subtle)",
                border: "1px solid var(--vk-border)",
              }}
            >
              {(["EUR", "USD"] as const).map((c) => (
                <button
                  key={c}
                  onClick={() => setCurrency(c)}
                  className="px-5 py-2 rounded-lg text-sm font-semibold transition-all"
                  style={{
                    background:
                      currency === c ? "var(--vk-accent-solid)" : "transparent",
                    color: currency === c ? "#fff" : "var(--vk-text-muted)",
                  }}
                >
                  {c === "EUR" ? "€ EUR" : "$ USD"}
                </button>
              ))}
            </div>

            {}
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
                      billing === b ? "var(--vk-accent-solid)" : "transparent",
                    color: billing === b ? "#fff" : "var(--vk-text-muted)",
                  }}
                >
                  {b === "year"
                    ? isFr
                      ? "Annuel"
                      : "Yearly"
                    : isFr
                      ? "Mensuel"
                      : "Monthly"}
                </button>
              ))}
            </div>
          </div>

          {}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4 mb-10">
            {plansToShow.map((plan) => {
              const price = formatPrice(plan, currency, billing);
              const period = isFr
                ? formatPricePeriodFr(plan, billing)
                : formatPricePeriod(plan, currency, billing);
              const isFree = plan.slug === "free";
              const isLifetime = plan.slug === "lifetime";
              const ctaHref = isFree
                ? isFr
                  ? "/fr/download"
                  : "/download"
                : isLifetime
                  ? isFr
                    ? "/fr/premium/checkout/crypto"
                    : "/premium/checkout/crypto"
                  : isFr
                    ? "/fr/premium"
                    : "/premium";
              const ctaLabel = isFree
                ? isFr
                  ? "Télécharger gratuitement"
                  : "Download Free"
                : isLifetime
                  ? isFr
                    ? "Payer en crypto"
                    : "Pay with Crypto"
                  : isFr
                    ? "Choisir Premium"
                    : "Get Premium";

              const isHighlighted = plan.accent;
              const cardBorder = isHighlighted
                ? `1px solid ${accentBorder}`
                : undefined;

              return (
                <div
                  key={plan.slug}
                  className="rounded-2xl p-6 flex flex-col relative"
                  style={{ ...cardBase, border: cardBorder || cardBase.border }}
                >
                  {getPlanBadge(plan) && (
                    <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                      <span
                        className="inline-flex items-center rounded-full px-3 py-1 font-mono text-xs uppercase tracking-wider"
                        style={{
                          background: "var(--vk-bg)",
                          color: isHighlighted
                            ? "var(--vk-accent)"
                            : "var(--vk-text-muted)",
                          border: `1px solid ${isHighlighted ? accentBorder : "var(--vk-border)"}`,
                        }}
                      >
                        {getPlanBadge(plan)}
                      </span>
                    </div>
                  )}
                  <div className="flex items-center gap-2 mb-3">
                    <span
                      className="text-sm font-bold uppercase tracking-wider"
                      style={{
                        color: isHighlighted
                          ? "var(--vk-accent)"
                          : "var(--vk-text-muted)",
                      }}
                    >
                      {getPlanName(plan)}
                    </span>
                  </div>
                  <div className="mb-1">
                    <p
                      className="text-xs mb-2"
                      style={{ color: "var(--vk-text-muted)" }}
                    >
                      {getPlanTagline(plan)}
                    </p>
                    <div className="flex items-baseline gap-1">
                      <span
                        className="text-2xl font-bold"
                        style={{ color: "var(--vk-text)" }}
                      >
                        {price}
                      </span>
                      <span
                        className="text-xs"
                        style={{ color: "var(--vk-text-muted)" }}
                      >
                        {period}
                      </span>
                    </div>
                    {/* Server-rendered yearly price: the card must state an
                        annual amount in the HTML, not only after the billing
                        toggle is clicked, so crawlers and no-JS readers see it. */}
                    {!isFree && !isLifetime && billing === "month" && (
                      <p
                        className="text-xs mt-1"
                        style={{ color: "var(--vk-text-muted)" }}
                      >
                        {isFr
                          ? `ou ${formatPrice(plan, currency, "year")} / an`
                          : `or ${formatPrice(plan, currency, "year")} / year`}
                      </p>
                    )}
                  </div>

                  {}
                  {!isFree && (
                    <div
                      className="mt-3 space-y-1.5 text-xs"
                      style={{ color: "var(--vk-text-muted)" }}
                    >
                      <div className="flex justify-between">
                        <span>{isFr ? "Cloud" : "Cloud"}</span>
                        <span style={{ color: "var(--vk-text)" }}>
                          {isFr
                            ? plan.quotasFr.cloudStorage
                            : plan.quotas.cloudStorage}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span>{isFr ? "Docs" : "Docs"}</span>
                        <span style={{ color: "var(--vk-text)" }}>
                          {isFr
                            ? plan.quotasFr.secureDocuments
                            : plan.quotas.secureDocuments}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span>{isFr ? "Fichier max" : "Max file"}</span>
                        <span style={{ color: "var(--vk-text)" }}>
                          {isFr
                            ? plan.quotasFr.maxFileSize
                            : plan.quotas.maxFileSize}
                        </span>
                      </div>
                    </div>
                  )}

                  <Link
                    href={ctaHref}
                    className="mt-5 w-full py-3 rounded-xl text-sm font-bold transition-all hover:opacity-90 active:scale-[0.98] text-center flex items-center justify-center gap-2"
                    style={{
                      background: isFree ? "transparent" : "var(--vk-accent-solid)",
                      color: isFree ? "var(--vk-text)" : "#fff",
                      border: isFree ? `1px solid var(--vk-border)` : undefined,
                    }}
                  >
                    {ctaLabel} <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              );
            })}
          </div>

          <p
            className="text-xs text-center -mt-6 mb-12"
            style={{ color: "var(--vk-text-muted)" }}
          >
            {isFr
              ? "* Politique d'usage équitable en cas d'utilisation excessive."
              : "* Fair use policy applies in case of excessive usage."}
          </p>

          {}
          <div className="grid sm:grid-cols-4 gap-4 mb-16 text-center">
            <TrustItem
              label={isFr ? "Open source" : "Open source"}
              value="GitHub"
            />
            <TrustItem
              label={isFr ? "Chiffrement" : "Encryption"}
              value="XChaCha20"
            />
            <TrustItem
              label={isFr ? "Dérivation de clé" : "Key derivation"}
              value="Argon2id"
            />
            <TrustItem
              label={isFr ? "Sans email" : "No email"}
              value={isFr ? "Aucun" : "None"}
            />
          </div>

          {}
          <div className="mb-16">
            <h2
              className="text-3xl font-black tracking-tight text-center mb-10"
              style={{ color: "var(--vk-text)" }}
            >
              {isFr ? "Comparaison détaillée" : "Feature-by-Feature Comparison"}
            </h2>
            <div className="overflow-hidden rounded-2xl" style={cardBase}>
              <div className="overflow-x-auto">
                <table
                  className="w-full min-w-[700px]"
                  style={{ tableLayout: "fixed" }}
                >
                  <colgroup>
                    <col style={{ width: "auto" }} />
                    <col style={{ width: "70px" }} />
                    <col style={{ width: "85px" }} />
                    <col style={{ width: "70px" }} />
                    <col style={{ width: "85px" }} />
                    <col style={{ width: "80px" }} />
                  </colgroup>
                  <thead>
                    <tr style={{ borderBottom: "1px solid var(--vk-border)" }}>
                      <th
                        className="text-left py-4 px-4 text-sm font-semibold"
                        style={{ color: "var(--vk-text)" }}
                      >
                        {isFr ? "Fonctionnalité" : "Feature"}
                      </th>
                      <th
                        className="text-center py-4 px-2 text-sm font-semibold"
                        style={{ color: "var(--vk-text-muted)" }}
                      >
                        Free
                      </th>
                      <th
                        className="text-center py-4 px-2 text-sm font-semibold"
                        style={{
                          color: "var(--vk-accent)",
                          background: "var(--vk-bg)",
                        }}
                      >
                        Premium
                      </th>
                      <th
                        className="text-center py-4 px-2 text-sm font-semibold"
                        style={{ color: "var(--vk-text-muted)" }}
                      >
                        Cloud Pro
                      </th>
                      <th
                        className="text-center py-4 px-2 text-sm font-semibold"
                        style={{ color: "var(--vk-text-muted)" }}
                      >
                        Ultimate
                      </th>
                      <th
                        className="text-center py-4 px-2 text-sm font-semibold"
                        style={{ color: "var(--vk-text-muted)" }}
                      >
                        Lifetime
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {}
                    <tr style={{ borderBottom: "1px solid var(--vk-border)" }}>
                      <td
                        className="py-3 px-4 text-sm font-medium"
                        style={{ color: "var(--vk-text)" }}
                      >
                        {isFr ? "Prix" : "Price"}
                      </td>
                      <td
                        className="py-3 px-2 text-center text-xs font-semibold whitespace-nowrap"
                        style={{ color: "var(--vk-text-muted)" }}
                      >
                        {isFr ? "0 €" : "€0"}
                      </td>
                      <td
                        className="py-3 px-2 text-center text-xs font-semibold whitespace-nowrap"
                        style={{
                          color: "var(--vk-text)",
                          background: "var(--vk-bg)",
                        }}
                      >
                        {formatPrice(PLANS[1], currency, billing)}
                      </td>
                      <td
                        className="py-3 px-2 text-center text-xs font-semibold whitespace-nowrap"
                        style={{ color: "var(--vk-text)" }}
                      >
                        {formatPrice(PLANS[2], currency, billing)}
                      </td>
                      <td
                        className="py-3 px-2 text-center text-xs font-semibold whitespace-nowrap"
                        style={{ color: "var(--vk-text)" }}
                      >
                        {formatPrice(PLANS[3], currency, billing)}
                      </td>
                      <td
                        className="py-3 px-2 text-center text-xs font-semibold whitespace-nowrap"
                        style={{ color: "var(--vk-text)" }}
                      >
                        {formatPrice(PLANS[4], currency, billing)}
                      </td>
                    </tr>
                    {}
                    {COMPARE_ROWS.map((row, idx) => (
                      <tr
                        key={idx}
                        style={{
                          borderBottom:
                            idx === COMPARE_ROWS.length - 1
                              ? "1px solid var(--vk-border)"
                              : "1px solid rgba(54,40,40,0.5)",
                        }}
                      >
                        <td
                          className="py-2.5 px-4 sm:px-6 text-sm"
                          style={{ color: "var(--vk-text-muted)" }}
                        >
                          {isFr ? row.labelFr : row.label}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <FeatureIcon ok={row.free} />
                        </td>
                        <td
                          className="py-2.5 px-3 text-center"
                          style={{ background: "var(--vk-bg)" }}
                        >
                          <FeatureIcon ok={row.premium} />
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <FeatureIcon ok={row.pro} />
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <FeatureIcon ok={row.ultimate} />
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <FeatureIcon ok={row.lifetime} />
                        </td>
                      </tr>
                    ))}
                    {}
                    {QUOTA_ROWS.map((row, idx) => (
                      <tr
                        key={idx}
                        style={{
                          borderBottom:
                            idx === QUOTA_ROWS.length - 1
                              ? "none"
                              : "1px solid rgba(54,40,40,0.5)",
                        }}
                      >
                        <td
                          className="py-2.5 px-4 sm:px-6 text-sm"
                          style={{ color: "var(--vk-text-muted)" }}
                        >
                          {isFr ? row.labelFr : row.label}
                        </td>
                        <td
                          className="py-2.5 px-3 text-center text-xs font-medium"
                          style={{ color: "var(--vk-text-muted)" }}
                        >
                          {isFr ? row.freeFr : row.free}
                        </td>
                        <td
                          className="py-2.5 px-3 text-center text-xs font-medium"
                          style={{
                            color: "var(--vk-text)",
                            background: "var(--vk-bg)",
                          }}
                        >
                          {isFr ? row.premiumFr : row.premium}
                        </td>
                        <td
                          className="py-2.5 px-3 text-center text-xs font-medium"
                          style={{ color: "var(--vk-text)" }}
                        >
                          {isFr ? row.proFr : row.pro}
                        </td>
                        <td
                          className="py-2.5 px-3 text-center text-xs font-medium"
                          style={{ color: "var(--vk-text)" }}
                        >
                          {isFr ? row.ultimateFr : row.ultimate}
                        </td>
                        <td
                          className="py-2.5 px-3 text-center text-xs font-medium"
                          style={{ color: "var(--vk-text)" }}
                        >
                          {isFr ? row.lifetimeFr : row.lifetime}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {}
          <div className="mb-16 max-w-3xl mx-auto">
            <h2
              className="text-3xl font-black tracking-tight text-center mb-10"
              style={{ color: "var(--vk-text)" }}
            >
              {isFr ? "Questions Fréquentes" : "Frequently Asked Questions"}
            </h2>
                        <Faq items={faq.map(({ q, a }) => ({ question: q, answer: a }))} linkLabel={isFr ? "Lien direct vers cette question" : "Direct link to this question"} />
          </div>

          {}
          <div
            className="rounded-3xl p-10 sm:p-14 text-center"
            style={cardBase}
          >
            <h2
              className="text-2xl sm:text-3xl font-black mb-4"
              style={{ color: "var(--vk-text)" }}
            >
              {isFr
                ? "Prêt à passer au niveau supérieur ?"
                : "Ready to upgrade your password security?"}
            </h2>
            <p
              className="text-sm sm:text-base max-w-xl mx-auto mb-8"
              style={{ color: "var(--vk-text-muted)" }}
            >
              {isFr
                ? "Le plan Free est gratuit pour toujours. Quand vous voulez plus, choisissez Premium, Cloud Pro, Ultimate ou Lifetime. Sans email, sans compte, sans pistage."
                : "The Free plan is free forever. When you want more, choose Premium, Cloud Pro, Ultimate or Lifetime. No email, no account, no tracking."}
            </p>
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <Link
                href={isFr ? "/fr/premium" : "/premium"}
                className="inline-flex items-center justify-center gap-2 px-8 h-12 rounded-xl text-sm font-semibold transition-all hover:opacity-90"
                style={{ background: "var(--vk-accent-solid)", color: "#fff" }}
              >
                {isFr ? "Voir les offres Premium" : "View Premium Plans"}{" "}
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href={isFr ? "/fr/download" : "/download"}
                className="inline-flex items-center justify-center gap-2 px-8 h-12 rounded-xl text-sm font-semibold border transition-all hover:opacity-90"
                style={{
                  borderColor: "var(--vk-border)",
                  color: "var(--vk-text)",
                  background: "transparent",
                }}
              >
                {isFr ? "Télécharger gratuitement" : "Download Free"}
              </Link>
            </div>
          </div>

          <div className="mt-12 flex justify-center"></div>
        </div>

        <LandingFooter />
      </div>
    </main>
  );
}

function TrustItem({ label, value }: { label: string; value: string }) {
  return (
    <div
      className="border rounded-2xl p-4"
      style={{
        borderColor: "var(--vk-border)",
        background: "var(--vk-bg-subtle)",
      }}
    >
      <div className="text-lg font-bold" style={{ color: "var(--vk-text)" }}>
        {value}
      </div>
      <div className="text-xs mt-1" style={{ color: "var(--vk-text-muted)" }}>
        {label}
      </div>
    </div>
  );
}
