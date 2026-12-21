"use client";

import { Shield, Zap, Lock, CreditCard, CheckCircle2, ShoppingBag, Nfc } from "lucide-react";
import { LandingHeader } from "@/components/landing/LandingHeader";
import { LandingFooter } from "@/components/landing/LandingFooter";
import { ParticleBackground } from "@/components/landing/ParticleBackground";
import { getAppOrigin } from "@/lib/siteHost";
import { Faq } from "@/components/landing/Faq";

export default function ShopClient() {
  const stripePaymentLink = "https://buy.stripe.com/bJe28r0Cv5Mqa2y3EYcjS00";
  const appOrigin = getAppOrigin();

  const features = [
  { icon: Lock, title: "Offline Security", description: "Your keys never leave the device. Fully air-gapped authentication." },
  { icon: Zap, title: "Fast Authentication", description: "Unlock your vault with a simple NFC tap — no typing needed." },
  { icon: Shield, title: "Durable Material", description: "Premium 3D printing, shock-resistant and built to last." }];


  const specs = [
  "NTAG215 NFC Chip",
  "Exclusive VaultKeepR design",
  "iOS & Android compatible",
  "Battery-free (Passive)"];


  return (
    <main id="main-content" tabIndex={-1}
      className="min-h-screen relative antialiased"
      style={{
        backgroundColor: "var(--vk-bg)",
        backgroundImage:
        "radial-gradient(ellipse 100% 65% at 50% -12%, rgba(212, 77, 77, 0.16) 0%, transparent 52%), radial-gradient(ellipse 50% 40% at 100% 60%, rgba(90, 35, 35, 0.12) 0%, transparent 45%), linear-gradient(168deg, #0f0a0a 0%, #161010 40%, #1a1212 62%, #0a0707 100%)",
        color: "var(--vk-text)"
      }}>

      <ParticleBackground />
      <div className="relative z-10">
        <LandingHeader vaultAppOrigin={appOrigin || undefined} />

        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-16 sm:py-24">
          {}
          <div
            className="pointer-events-none absolute left-1/2 top-[4%] -translate-x-1/2 w-[min(100%,500px)] h-48 rounded-full blur-[100px] opacity-25"
            style={{ background: "var(--vk-accent)" }}
            aria-hidden />


          {}
          <div className="flex justify-center mb-8">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border" style={{
              borderColor: "rgba(212, 77, 77, 0.2)",
              background: "rgba(212, 77, 77, 0.06)"
            }}>
              <ShoppingBag className="w-3.5 h-3.5" style={{ color: "var(--vk-accent)" }} />
              <span className="text-xs font-semibold tracking-wide uppercase" style={{ color: "var(--vk-accent)" }}>
                Official Store
              </span>
            </div>
          </div>

          <div className="grid lg:grid-cols-2 gap-12 lg:gap-16 items-start">
            {}
            <div
              className="relative aspect-square rounded-2xl overflow-hidden"
              style={{
                border: "1px solid var(--vk-border)",
                boxShadow: "0 20px 48px rgba(0,0,0,0.35), 0 0 40px rgba(212,77,77,0.06), inset 0 1px 0 rgba(255,255,255,0.04)"
              }}>

              <div
                className="w-full h-full flex flex-col items-center justify-center gap-4"
                style={{ background: "radial-gradient(ellipse at 30% 20%, rgba(212,77,77,0.14) 0%, transparent 55%), linear-gradient(160deg, #1c1111 0%, #140c0c 55%, #0d0808 100%)" }}
                role="img"
                aria-label="VaultKeepR NFC Keychain">
                <Nfc className="w-20 h-20" style={{ color: "var(--vk-accent)" }} />
                <span className="text-xs font-semibold tracking-wide uppercase" style={{ color: "var(--vk-text-muted)" }}>
                  NFC Keychain
                </span>
              </div>

              <div className="absolute inset-0 ring-1 ring-inset ring-white/[0.06] rounded-2xl"></div>
            </div>

            {}
            <div>
              <h1
                className="text-3xl sm:text-4xl md:text-[2.75rem] font-bold tracking-[-0.03em] leading-[1.1] mb-4"
                style={{ color: "var(--vk-text)" }}>

                The Ultimate Unlock Key
              </h1>
              <p
                className="text-base sm:text-lg leading-relaxed mb-8"
                style={{ color: "var(--vk-text-muted)" }}>

                Take your security to the next level with the VaultKeepR NFC keychain.
                Precision 3D-printed, allowing you to unlock your vault with a simple tap.
              </p>

              {}
              <div
                className="rounded-2xl p-6 mb-8"
                style={{
                  border: "1px solid var(--vk-border)",
                  background: "rgba(26, 18, 18, 0.65)",
                  boxShadow: "0 8px 24px rgba(0,0,0,0.2)"
                }}>

                <div className="flex items-baseline gap-3">
                  <span className="text-4xl sm:text-5xl font-extrabold tracking-tight" style={{ color: "var(--vk-text)" }}>€4.99</span>
                  <span className="text-sm font-medium" style={{ color: "var(--vk-text-muted)" }}>VAT inc.</span>
                </div>
                <p className="mt-2 text-sm font-medium" style={{ color: "var(--vk-text-muted)" }}>
                  Shipping: France (€1.99) · Europe (€4.99)
                </p>
              </div>

              {}
              <a
                href={stripePaymentLink}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2.5 rounded-xl px-10 h-14 text-base font-semibold transition-all hover:opacity-[0.96] active:scale-[0.99] mb-10 w-full sm:w-auto"
                style={{
                  background: "linear-gradient(145deg, var(--vk-accent-solid) 0%, #b83a3a 100%)",
                  color: "#fff",
                  boxShadow: "0 6px 24px var(--vk-accent-glow)"
                }}>

                <CreditCard className="w-5 h-5" />
                Buy now via Stripe
              </a>

              {}
              <div
                className="rounded-2xl p-6 mb-8"
                style={{
                  border: "1px solid var(--vk-border)",
                  background: "rgba(26, 18, 18, 0.55)",
                  boxShadow: "0 8px 24px rgba(0,0,0,0.2)"
                }}>

                <h3 className="text-sm font-semibold uppercase tracking-wide mb-4" style={{ color: "var(--vk-text-muted)" }}>
                  Specifications
                </h3>
                <div className="grid sm:grid-cols-2 gap-3">
                  {specs.map((spec, idx) =>
                  <div key={idx} className="flex items-center gap-2.5">
                      <CheckCircle2 className="w-4.5 h-4.5 shrink-0" style={{ color: "var(--vk-accent)" }} />
                      <span className="text-sm" style={{ color: "var(--vk-text)" }}>{spec}</span>
                    </div>
                  )}
                </div>
              </div>

              {}
              <div className="space-y-4">
                {features.map((feat, idx) =>
                <div
                  key={idx}
                  className="flex gap-4 p-5 rounded-2xl transition-all duration-300 hover:-translate-y-0.5"
                  style={{
                    border: "1px solid var(--vk-border)",
                    background: "rgba(26, 18, 18, 0.55)",
                    boxShadow: "0 8px 24px rgba(0,0,0,0.2)"
                  }}>

                    <div
                    className="flex-shrink-0 flex items-center justify-center w-12 h-12 rounded-xl"
                    style={{ background: "var(--vk-accent-soft)", color: "var(--vk-accent)" }}>

                      <feat.icon className="w-5 h-5" strokeWidth={1.5} />
                    </div>
                    <div>
                      <h3 className="font-semibold text-[0.95rem]" style={{ color: "var(--vk-text)" }}>{feat.title}</h3>
                      <p className="text-sm mt-1 leading-relaxed" style={{ color: "var(--vk-text-muted)" }}>{feat.description}</p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {}

          <section className="mt-20 space-y-16">
            <div>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-[-0.02em] mb-4" style={{ color: "var(--vk-text)" }}>
                The physical key for your zero-knowledge vault
              </h2>
              <div className="space-y-4 text-base sm:text-lg leading-relaxed" style={{ color: "var(--vk-text-muted)" }}>
                <p>
                  Most password managers tie your access to a server, an email, or a phone number. VaultKeepR does
                  none of that — and the NFC keychain keeps the same idea in your pocket. It is a passive NTAG215
                  tag, so there is no battery to charge and nothing to break.
                </p>
                <p>
                  Tap it to your phone and it completes the unlock handshake locally. Your master keys and vault
                  data stay on your device; the keychain never sends secrets over the network. It is a durable,
                  everyday carry for people who would rather hold their access than rent it.
                </p>
                <p>
                  Access lives in your wallet and on your device — not in an account — so you keep full control of
                  your vault at all times.
                </p>
              </div>
            </div>

            <div>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-[-0.02em] mb-6" style={{ color: "var(--vk-text)" }}>
                Frequently asked questions
              </h2>
              <Faq
                items={[
                  {
                    question: "Is the VaultKeepR keychain compatible with my phone?",
                    answer: "Yes. The NTAG215 chip follows the NFC standard, so it works with nearly any iPhone or Android device with NFC — tap and go, no pairing or configuration."
                  },
                  {
                    question: "Does the keychain store my passwords?",
                    answer: "No. It stores only what is needed to complete the unlock handshake. Your passwords and vault data stay encrypted on your device, so losing the keychain never exposes your vault."
                  },
                  {
                    question: "Does it need a battery?",
                    answer: "No. It is a passive NFC tag, powered only at the moment of the tap by your phone's field. Nothing to charge and nothing to wear out."
                  },
                  {
                    question: "What are the shipping options?",
                    answer: "We ship to France for 1.99 EUR and across Europe for 4.99 EUR. The purchase is completed securely on Stripe."
                  }
                ]}
                linkLabel="Direct link to this question" />
            </div>
          </section>

          {}
          <div className="flex justify-center mt-16">
          </div>
        </div>

        <LandingFooter />
      </div>
    </main>);

}
