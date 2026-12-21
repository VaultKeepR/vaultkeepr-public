"use client";

import { useState } from "react";
import Link from "next/link";
import { Languages, Shield, Key, Cloud, Smartphone, ArrowRight, Sparkles } from "lucide-react";
import { motion } from "framer-motion";
import { APP_NAME } from "@/lib/branding";
import { Logo } from "@/components/Logo";
import { useLocale } from "@/context/LocaleContext";
import { ParticleBackground } from "@/components/landing/ParticleBackground";
import { LandingFooter } from "@/components/landing/LandingFooter";
import { ComingSoonCountdown } from "@/components/landing/ComingSoonCountdown";

const ACCENT = "#e55757";

const FEATURES = [
{ icon: Shield, titleKey: "landing.comingSoonFeat1Title", descKey: "landing.comingSoonFeat1Desc", color: ACCENT },
{ icon: Key, titleKey: "landing.comingSoonFeat2Title", descKey: "landing.comingSoonFeat2Desc", color: ACCENT },
{ icon: Cloud, titleKey: "landing.comingSoonFeat3Title", descKey: "landing.comingSoonFeat3Desc", color: ACCENT },
{ icon: Smartphone, titleKey: "landing.comingSoonFeat4Title", descKey: "landing.comingSoonFeat4Desc", color: ACCENT }];


export function ComingSoonPage() {
  const { locale, setLocale, t } = useLocale();
  const [email, setEmail] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !email.includes("@")) return;

    setSubmitted(true);
  };

  return (
    <main id="main-content" tabIndex={-1}
      className="min-h-screen relative antialiased flex flex-col"
      style={{
        backgroundColor: "var(--vk-bg)",
        backgroundImage:
        "radial-gradient(ellipse 100% 65% at 50% -12%, rgba(212, 77, 77, 0.16) 0%, transparent 52%), radial-gradient(ellipse 50% 40% at 100% 60%, rgba(90, 35, 35, 0.12) 0%, transparent 45%), linear-gradient(168deg, #0f0a0a 0%, #161010 40%, #1a1212 62%, #0a0707 100%)",
        color: "var(--vk-text)"
      }}>
      <ParticleBackground />
      <div className="relative z-10 flex flex-col flex-1">
        {}
        <header
          className="sticky top-0 z-20 border-b backdrop-blur-xl"
          style={{
            borderColor: "var(--vk-border)",
            background: "linear-gradient(180deg, rgba(26, 18, 18, 0.92) 0%, rgba(21, 14, 14, 0.88) 100%)"
          }}>
          <div className="mx-auto max-w-6xl px-4 sm:px-6 h-[4rem] sm:h-[4.25rem] flex items-center justify-between gap-4">
            <Link
              href="/"
              className="flex items-center gap-2.5 text-lg sm:text-xl font-semibold tracking-tight hover:opacity-90 transition-opacity shrink-0"
              style={{ color: "var(--vk-text)" }}>
              <Logo size={38} className="rounded-xl shadow-lg shadow-black/40" />
              {APP_NAME}
            </Link>
            <button
              type="button"
              onClick={() => setLocale(locale === "fr" ? "en" : "fr")}
              className="flex items-center gap-1.5 text-sm px-2.5 py-1.5 rounded-lg transition-colors"
              style={{ color: "var(--vk-text-muted)" }}
              title={locale === "fr" ? t("landing.langSwitchToEn") : t("landing.langSwitchToFr")}>
              <Languages className="w-4 h-4 shrink-0" strokeWidth={2} />
              <span className="font-medium tabular-nums">{locale === "fr" ? "FR" : "EN"}</span>
            </button>
          </div>
        </header>

        {}
        <section className="relative mx-auto max-w-6xl px-4 sm:px-6 pt-16 sm:pt-24 pb-8 sm:pb-12 flex-1 flex flex-col w-full">
          {}
          <div
            className="pointer-events-none absolute left-1/2 top-[4%] -translate-x-1/2 w-[min(100%,600px)] h-56 rounded-full blur-[120px] opacity-30"
            style={{ background: "var(--vk-accent)" }}
            aria-hidden />


          <motion.div
            className="relative max-w-3xl mx-auto text-center space-y-6 sm:space-y-8"
            initial={{ opacity: 1, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}>

            {}
            <div className="flex justify-center">
              <Logo size={88} className="rounded-2xl shadow-2xl shadow-black/50 ring-1 ring-white/[0.06]" />
            </div>

            {}
            <div className="flex justify-center">
              <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border" style={{
                borderColor: "rgba(212, 77, 77, 0.2)",
                background: "rgba(212, 77, 77, 0.06)"
              }}>
                <Sparkles className="w-3.5 h-3.5" style={{ color: "var(--vk-accent)" }} />
                <span className="text-xs font-semibold tracking-wide uppercase" style={{ color: "var(--vk-accent)" }}>
                  {t("landing.comingSoonCountdownTitle")}
                </span>
              </div>
            </div>

            {}
            <div className="space-y-3 sm:space-y-4">
              <h1
                className="text-4xl sm:text-5xl md:text-[3.5rem] font-bold tracking-[-0.03em] leading-[1.08]"
                style={{ color: "var(--vk-text)" }}>
                {t("landing.comingSoonTitle")}
              </h1>
              <p
                className="text-base sm:text-lg md:text-xl leading-relaxed max-w-2xl mx-auto"
                style={{ color: "var(--vk-text-muted)" }}>
                {t("landing.comingSoonSubtitle")}
              </p>
            </div>

            {}
            <div className="pt-2 sm:pt-4 max-w-md mx-auto">
              {submitted ?
              <motion.div
                initial={{ opacity: 1, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl border"
                style={{
                  borderColor: "rgba(74, 222, 128, 0.2)",
                  background: "rgba(74, 222, 128, 0.06)",
                  color: "#4ade80"
                }}>

                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6L9 17l-5-5" /></svg>
                  <span className="text-sm font-medium">{t("landing.comingSoonEmailSuccess")}</span>
                </motion.div> :

              <form onSubmit={handleSubmit} className="flex gap-2.5">
                  <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={t("landing.comingSoonEmailPlaceholder")}
                  className="flex-1 px-4 py-3 rounded-xl text-sm outline-none transition-all focus:ring-2"
                  style={{
                    background: "rgba(26, 18, 18, 0.8)",
                    border: "1px solid var(--vk-border)",
                    color: "var(--vk-text)"
                  }}
                  required />

                  <button
                  type="submit"
                  className="flex items-center gap-2 px-5 py-3 rounded-xl text-sm font-semibold transition-all hover:-translate-y-0.5"
                  style={{
                    background: "linear-gradient(135deg, #d32f2f 0%, #b71c1c 100%)",
                    color: "white",
                    boxShadow: "0 4px 20px rgba(211, 47, 47, 0.35)"
                  }}>

                    {t("landing.comingSoonEmailCta")}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>
              }
            </div>

            {}
            <div className="flex flex-wrap justify-center gap-2 sm:gap-3 pt-1">
              {[t("landing.heroTagIpfs"), t("landing.heroTagWallet"), t("landing.heroTagE2e")].map((label) =>
              <span
                key={label}
                className="inline-flex items-center rounded-full border px-3.5 py-1.5 text-xs font-medium tracking-wide"
                style={{
                  borderColor: "var(--vk-border)",
                  background: "rgba(26, 18, 18, 0.65)",
                  color: "var(--vk-text-muted)"
                }}>
                  {label}
                </span>
              )}
            </div>
          </motion.div>

          {}
          <ComingSoonCountdown />

          {}
          <motion.div
            className="mt-20 sm:mt-28"
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, margin: "-80px" }}
            variants={{
              hidden: { opacity: 0 },
              visible: { opacity: 1, transition: { staggerChildren: 0.12 } }
            }}>

            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
              {FEATURES.map(({ icon: Icon, titleKey, descKey, color }, i) =>
              <motion.div
                key={titleKey}
                variants={{
                  hidden: { opacity: 0, y: 24 },
                  visible: { opacity: 1, y: 0, transition: { type: "spring", stiffness: 200, damping: 20 } }
                }}
                className="group relative rounded-2xl p-6 transition-all duration-300 hover:-translate-y-1"
                style={{
                  border: "1px solid var(--vk-border)",
                  background: "linear-gradient(165deg, rgba(26,18,18,0.95) 0%, rgba(18,12,12,0.85) 100%)",
                  boxShadow: "0 12px 36px rgba(0,0,0,0.2), inset 0 1px 0 rgba(255,255,255,0.03)"
                }}>

                  {}
                  <div
                  className="absolute inset-0 rounded-2xl opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none"
                  style={{ background: `linear-gradient(135deg, ${color}10 0%, transparent 55%)` }} />

                  <div className="relative">
                    <div
                    className="inline-flex p-2.5 rounded-xl mb-4"
                    style={{ background: `${color}12`, border: `1px solid ${color}20` }}>

                      <Icon className="w-5 h-5" style={{ color }} strokeWidth={1.8} />
                    </div>
                    <h3 className="font-semibold text-[0.95rem] mb-1.5" style={{ color: "var(--vk-text)" }}>
                      {t(titleKey)}
                    </h3>
                    <p className="text-xs leading-relaxed" style={{ color: "var(--vk-text-muted)" }}>
                      {t(descKey)}
                    </p>
                  </div>
                </motion.div>
              )}
            </div>
          </motion.div>

          {}
          <div className="mt-16 sm:mt-20 flex flex-wrap justify-center gap-3">
            {["Ethereum", "IPFS", "Argon2id", "XChaCha20", "Account Abstraction", "Base"].map((tech) =>
            <span
              key={tech}
              className="px-4 py-2 rounded-lg text-xs font-medium transition-colors"
              style={{
                border: "1px solid var(--vk-border)",
                background: "rgba(26, 18, 18, 0.5)",
                color: "var(--vk-text-muted)"
              }}>

                {tech}
              </span>
            )}
          </div>
        </section>

        <LandingFooter />
      </div>
    </main>);

}
