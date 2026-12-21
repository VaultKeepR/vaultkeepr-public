import type { ReactNode } from "react";
import { LandingHeader } from "@/components/landing/LandingHeader";
import { LandingFooter } from "@/components/landing/LandingFooter";
import { RevealRuntime } from "@/components/site/RevealRuntime";
import { Toc } from "@/components/site/Toc";

/**
 * Shared shell for the five legal routes in both locales (design spec §2.7,
 * §4.4-§4.8): sticky nav, page head (mono kicker + H1 + "Updated" stamp),
 * 68ch prose column, sticky TOC on the right, full four-group footer.
 *
 * The page keeps its own copy and JSON-LD; only the chrome is shared.
 */
export function LegalPageShell({
  label,
  title,
  updated,
  lang = "en",
  withToc = true,
  tocLabel = "On this page",
  headExtra,
  pageFooter,
  children,
}: {
  label: string;
  title: string;
  updated?: string;
  lang?: "en" | "fr";
  withToc?: boolean;
  tocLabel?: string;
  headExtra?: ReactNode;
  pageFooter?: ReactNode;
  children: ReactNode;
}) {
  return (
    <main
      id="main-content"
      tabIndex={-1}
      lang={lang === "fr" ? "fr" : undefined}
      className="min-h-screen"
      style={{ backgroundColor: "var(--vk-bg)", color: "var(--vk-text)" }}
    >
      <RevealRuntime />
      <LandingHeader />
      <div className="vk-container vk-page-shell">
        <div className="vk-page-layout">
          <article className="vk-page-col">
            <header className="vk-page-head">
              <span className="vk-label">{label}</span>
              <h1>{title}</h1>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                {updated ? <p className="vk-stamp">{updated}</p> : null}
                {headExtra}
              </div>
            </header>
            <div className="vk-prose">{children}</div>
            {pageFooter}
          </article>
          {withToc ? <Toc rootSelector=".vk-page-col" label={tocLabel} /> : null}
        </div>
      </div>
      <LandingFooter />
    </main>
  );
}