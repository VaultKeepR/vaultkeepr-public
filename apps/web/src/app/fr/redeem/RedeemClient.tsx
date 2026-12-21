"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { LandingHeader } from "@/components/landing/LandingHeader";
import { ParticleBackground } from "@/components/landing/ParticleBackground";
import { Logo } from "@/components/Logo";
import { CheckCircle2, XCircle, KeyRound, Loader2, Chrome, Smartphone } from "lucide-react";
import { useLocale } from "@/context/LocaleContext";

type Phase = "idle" | "checking" | "valid" | "invalid";

const KEY_RE = /^VK-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/;

function normalizeKey(raw: string): string {
  return raw.trim().toUpperCase();
}

export default function RedeemClient() {
  const { t, locale } = useLocale();
  const [key, setKey] = useState("");
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const normalized = normalizeKey(key);
    if (!KEY_RE.test(normalized)) {
      setPhase("invalid");
      setError(
        locale === "fr"
          ? "Format attendu : VK-XXXX-XXXX-XXXX-XXXX (chiffres et lettres, sans 0/1/I/O)."
          : "Expected format: VK-XXXX-XXXX-XXXX-XXXX (letters and digits, no 0/1/I/O)."
      );
      return;
    }
    setPhase("checking");
    setError(null);
    try {
      const res = await fetch("/api/redeem/check", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ key: normalized })
      });
      const data = (await res.json()) as { ok: boolean; error?: string; tier?: string; premiumUntil?: string };
      if (res.ok && data.ok) {
        setPhase("valid");
      } else {
        setPhase("invalid");
        setError(
          data.error ??
          (locale === "fr" ? "Code introuvable ou déjà utilisé. Contactez le support." : "Code not found or already used. Contact support.")
        );
      }
    } catch {
      setPhase("invalid");
      setError(locale === "fr" ? "Erreur réseau. Réessayez." : "Network error. Please try again.");
    }
  };

  const copy = locale === "fr" ? COPY_FR : COPY_EN;

  return (
    <div className="relative min-h-dvh overflow-hidden bg-[#0f0a0a] text-[#f2eded]">
      <ParticleBackground />
      <LandingHeader />
      <main className="relative z-10 mx-auto flex w-full max-w-2xl flex-col items-center px-6 pb-24 pt-16">
        <div className="flex items-center gap-3">
          <Logo size={52} />
          <span className="text-xl font-bold tracking-tight">{APP_BRAND}</span>
        </div>

        <h1 className="mt-8 text-center text-3xl font-extrabold tracking-tight sm:text-4xl">
          {copy.title}
        </h1>
        <p className="mt-3 max-w-lg text-center text-sm leading-relaxed text-[#f2eded]/70">
          {copy.subtitle}
        </p>

        <form
          onSubmit={onSubmit}
          className="mt-10 w-full rounded-2xl border border-[rgba(212,77,77,0.35)] bg-[linear-gradient(165deg,rgba(26,18,18,0.96)_0%,rgba(21,14,14,0.92)_100%)] p-6 shadow-[0_20px_48px_rgba(0,0,0,0.35)] sm:p-8"
        >
          <label htmlFor="redeem-key" className="flex items-center gap-2 text-sm font-medium text-[#f2eded]/80">
            <KeyRound className="h-4 w-4" style={{ color: "var(--vk-accent)" }} />
            {copy.codeLabel}
          </label>
          <input
            id="redeem-key"
            name="key"
            type="text"
            autoComplete="off"
            spellCheck={false}
            placeholder="VK-XXXX-XXXX-XXXX-XXXX"
            value={key}
            onChange={(e) => {
              setKey(e.target.value);
              if (phase !== "idle") {
                setPhase("idle");
                setError(null);
              }
            }}
            className="mt-3 w-full rounded-xl border border-white/10 bg-black/40 px-4 py-3.5 font-mono text-base tracking-wider text-white placeholder:text-white/25 focus:border-[rgba(212,77,77,0.6)] focus:outline-none focus:ring-2 focus:ring-[rgba(212,77,77,0.25)]"
          />

          {phase === "invalid" && error ? (
            <p className="mt-3 flex items-start gap-2 text-sm text-[#f06a6a]" role="alert">
              <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
              {error}
            </p>
          ) : null}

          {phase === "valid" ? (
            <div className="mt-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4" role="status">
              <p className="flex items-center gap-2 text-sm font-semibold text-emerald-400">
                <CheckCircle2 className="h-4 w-4" />
                {copy.validTitle}
              </p>
              <ol className="mt-3 space-y-2.5 text-sm leading-relaxed text-[#f2eded]/80">
                {copy.validSteps.map((step, i) => (
                  <li key={i} className="flex gap-2.5">
                    <span className="font-mono text-[#f06a6a]">{i + 1}.</span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
              <div className="mt-4 flex flex-wrap gap-3">
                <Link
                  href="/download"
                  className="inline-flex items-center gap-2 rounded-lg bg-[var(--vk-accent)] px-4 py-2.5 text-sm font-semibold text-white transition hover:opacity-90"
                >
                  <Chrome className="h-4 w-4" />
                  {copy.installExtension}
                </Link>
                <Link
                  href="/download"
                  className="inline-flex items-center gap-2 rounded-lg border border-white/15 px-4 py-2.5 text-sm font-semibold text-[#f2eded]/85 transition hover:bg-white/5"
                >
                  <Smartphone className="h-4 w-4" />
                  {copy.installMobile}
                </Link>
              </div>
              <p className="mt-3 text-xs text-[#f2eded]/50">{copy.validNote}</p>
            </div>
          ) : null}

          <button
            type="submit"
            disabled={phase === "checking" || phase === "valid"}
            className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--vk-accent)] px-5 py-3.5 text-base font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {phase === "checking" ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                {copy.checking}
              </>
            ) : (
              copy.cta
            )}
          </button>
        </form>

        <p className="mt-6 max-w-lg text-center text-xs leading-relaxed text-[#f2eded]/45">
          {copy.footer}
        </p>
      </main>
    </div>
  );
}

const APP_BRAND = "VaultKeepR";

const COPY_EN = {
  title: "Redeem your code",
  subtitle: "Enter the license code from your AppSumo order to verify it, then activate Ultimate in the app of your choice.",
  codeLabel: "License code",
  cta: "Verify my code",
  checking: "Checking…",
  validTitle: "Code verified: Ultimate unlocked",
  validSteps: [
    "Install the VaultKeepR extension or mobile app (links below).",
    "Open Settings → Premium in the app.",
    "Paste this exact code and confirm:",
    "Your Ultimate features unlock immediately on this device. For other devices, repeat step 3 with the same code (up to 10 devices)."
  ],
  installExtension: "Browser extension",
  installMobile: "Mobile app",
  validNote: "Keep this code: it is your proof of purchase and the key to re-activate on new devices.",
  footer: "One code activates Ultimate on up to 10 devices. Trouble with a code? Contact: support@vaultkeepr.xyz"
} as const;

const COPY_FR = {
  title: "Utiliser votre code",
  subtitle: "Saisissez le code de licence reçu avec votre commande AppSumo pour le vérifier, puis activez Ultimate dans l'application de votre choix.",
  codeLabel: "Code de licence",
  cta: "Vérifier mon code",
  checking: "Vérification…",
  validTitle: "Code vérifié : Ultimate débloqué",
  validSteps: [
    "Installez l'extension VaultKeepR ou l'application mobile (liens ci-dessous).",
    "Ouvrez Réglages → Premium dans l'application.",
    "Collez ce code exact et validez :",
    "Vos fonctions Ultimate s'activent immédiatement sur cet appareil. Pour vos autres appareils, recommencez l'étape 3 avec le même code (jusqu'à 10 appareils)."
  ],
  installExtension: "Extension navigateur",
  installMobile: "Application mobile",
  validNote: "Conservez ce code : c'est votre preuve d'achat et la clé de réactivation sur un nouvel appareil.",
  footer: "Un code active Ultimate sur 10 appareils maximum. Problème avec un code ? Contact : support@vaultkeepr.xyz"
} as const;
