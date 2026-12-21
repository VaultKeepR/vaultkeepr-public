import Link from "next/link";
import { ArrowRight, Download, ShieldCheck } from "lucide-react";
import { APP_NAME } from "@/lib/branding";
import { LandingHeader } from "@/components/landing/LandingHeader";
import { LandingFooter } from "@/components/landing/LandingFooter";
import { Faq } from "@/components/landing/Faq";
import type { MigrationPage } from "@/lib/migrationPages";

interface MigrationViewProps {
  page: MigrationPage;
  lang: "en" | "fr";
}

/**
 * Shared body for /migrate/<slug> (EN) and /fr/migrate/<slug> (FR).
 *
 * Copy comes from Writer's draft; the only edited sentence is the import path,
 * which now names the three surfaces verified in the app code. The page is a
 * landing for the migration intent and hands the step-by-step to the docs.
 */
export function MigrationView({ page, lang }: MigrationViewProps) {
  const copy = page[lang];
  const isFr = lang === "fr";

  return (
    <>
      <LandingHeader />
      <main
        id="main-content"
        tabIndex={-1}
        className="min-h-screen relative bg-[#0a0505] text-white font-sans antialiased selection:bg-vk-accent/30"
      >
        <div className="relative z-10">
          <div className="mx-auto max-w-3xl px-4 sm:px-6 py-16 sm:py-24">
            <div className="text-center mb-14 relative">
              <div className="absolute left-1/2 top-0 -translate-x-1/2 w-80 h-32 bg-vk-accent/10 rounded-full blur-[80px]" />
              <h1 className="text-3xl sm:text-5xl font-black tracking-tight mt-3 mb-6 hyphens-auto break-words">
                {copy.h1}
              </h1>
              {copy.answer ? (
                <p className="text-lg text-white/90 max-w-2xl mx-auto leading-relaxed mb-5">
                  {copy.answer}
                </p>
              ) : null}
              <p className="text-lg text-vk-muted max-w-2xl mx-auto leading-relaxed">
                {copy.intro}
              </p>
              <a
                href={copy.docHref}
                className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-vk-accent hover:underline"
              >
                {copy.docLabel}
                <ArrowRight className="w-4 h-4" />
              </a>
            </div>

            <div className="space-y-10">
              {copy.sections.map((section) => (
                <section key={section.title}>
                  <h2 className="text-xl sm:text-2xl font-bold mb-3">
                    {section.title}
                  </h2>
                  <p className="text-sm sm:text-base text-vk-muted leading-relaxed">
                    {section.body}
                  </p>
                </section>
              ))}
            </div>

            {copy.related?.length ? (
              <section className="mt-12">
                <h2 className="text-xl sm:text-2xl font-bold mb-3">
                  {isFr ? "À lire ensuite" : "Read next"}
                </h2>
                <ul className="space-y-2 text-sm sm:text-base">
                  {copy.related.map((item) => (
                    <li key={item.href}>
                      <Link href={item.href} className="text-vk-accent hover:underline">
                        {item.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            {copy.faq?.length ? (
              <section className="mt-14">
                <h2 className="text-xl sm:text-2xl font-bold mb-4">
                  {isFr ? "Questions fréquentes" : "Frequently asked questions"}
                </h2>
                <Faq
                  items={copy.faq.map(({ question, answer }) => ({ question, answer }))}
                  linkLabel={isFr ? "Lien direct vers cette question" : "Direct link to this question"}
                />
              </section>
            ) : null}

            <div
              className="mt-14 rounded-2xl p-6 sm:p-8"
              style={{ border: "1px solid var(--vk-border)", background: "var(--vk-bg)" }}
            >
              <h2 className="text-lg font-semibold mb-3 flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-vk-accent" />
                {isFr
                  ? `Ce que ${APP_NAME} demande, et ce qu'il ne demande pas`
                  : `What ${APP_NAME} asks for, and what it does not`}
              </h2>
              <p className="text-sm leading-relaxed mb-4" style={{ color: "var(--vk-text-muted)" }}>
                {isFr
                  ? "Aucune adresse email et aucun compte ne sont demandés. Le coffre est chiffré sur votre appareil avant toute synchronisation, et les valeurs ne quittent jamais votre machine en clair."
                  : "No email address and no account. The vault is encrypted on your device before any synchronization, and values never leave your machine in clear text."}
              </p>
              <div className="flex flex-wrap gap-4">
                <Link
                  href={isFr ? "/fr/download" : "/download"}
                  className="inline-flex items-center gap-2 text-sm font-semibold text-vk-accent hover:underline"
                >
                  <Download className="w-4 h-4" />
                  {isFr ? "Télécharger VaultKeepR" : "Download VaultKeepR"}
                </Link>
                {copy.singleCta ? null : (
                  <Link
                    href={isFr ? "/fr/auto-heberge" : "/self-hosted"}
                    className="inline-flex items-center gap-2 text-sm font-semibold text-vk-muted hover:underline"
                  >
                    {isFr ? "Auto-héberger" : "Self-host it"}
                  </Link>
                )}
              </div>
            </div>
          </div>
        </div>
      </main>
      <LandingFooter />
    </>
  );
}
