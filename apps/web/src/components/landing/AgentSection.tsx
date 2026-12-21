"use client";

import Link from "next/link";
import { useLocale } from "@/context/LocaleContext";
import { CheckCircle2, Terminal, ArrowRight } from "lucide-react";

/**
 * Landing section for the agent mandate and the agent CLI.
 *
 * Copy source: Writer's product copy (2026-12-01), facts from
 * packages/agent-cli/README.md and packages/core/src/agent-mandate.ts.
 * Deliberate framing: no guarantee that a secret cannot leak through an
 * allowed command, and no subcommand is said to print a value.
 */
export function AgentSection() {
  const { locale, t } = useLocale();
  const isFr = locale === "fr";
  const docsHref = (path: string) =>
    `https://docs.vaultkeepr.xyz${isFr ? "/fr" : ""}${path}`;

  const points = [
    t("landing.agentPoint1"),
    t("landing.agentPoint2"),
    t("landing.agentPoint3")
  ];

  return (
    <section className="mx-auto max-w-5xl px-4 sm:px-6 py-14">
      <div className="rounded-3xl border p-6 sm:p-10" style={{ borderColor: "var(--vk-border)", background: "var(--vk-bg-subtle)" }}>
        <h2 className="text-2xl sm:text-3xl font-black tracking-tight mb-3" style={{ color: "var(--vk-text)" }}>
          {t("landing.agentTitle")}
        </h2>
        <p className="text-sm sm:text-base leading-relaxed mb-6" style={{ color: "var(--vk-muted)" }}>
          {t("landing.agentIntro")}
        </p>
        <ul className="space-y-3 mb-6">
          {points.map((point) => (
            <li key={point} className="flex gap-2 items-start text-sm leading-relaxed" style={{ color: "var(--vk-muted)" }}>
              <CheckCircle2 className="w-4 h-4 text-vk-accent mt-0.5 shrink-0" />
              <span>{point}</span>
            </li>
          ))}
        </ul>
        <Link
          href={docsHref("/docs/agent-mandate")}
          className="inline-flex items-center gap-2 text-sm font-semibold text-vk-accent hover:underline"
        >
          {t("landing.agentCta")}
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>

      <div className="mt-8 rounded-3xl border p-6 sm:p-10" style={{ borderColor: "var(--vk-border)", background: "var(--vk-bg-subtle)" }}>
        <h2 className="text-2xl sm:text-3xl font-black tracking-tight mb-3 flex items-center gap-2" style={{ color: "var(--vk-text)" }}>
          <Terminal className="w-6 h-6 text-vk-accent" />
          {t("landing.cliTitle")}
        </h2>
        <p className="text-sm sm:text-base leading-relaxed mb-5" style={{ color: "var(--vk-muted)" }}>
          {t("landing.cliIntro")}
        </p>
        <pre className="overflow-x-auto rounded-xl border p-4 text-xs sm:text-sm leading-relaxed mb-5" style={{ borderColor: "var(--vk-border)", background: "var(--vk-bg)" }}>
          <code>{`npm i -g @vaultkeepr/agent-cli

vaultkeepr-agent init                  ${isFr ? "# appairage avec votre téléphone par QR code" : "# pair with your phone by QR code"}
vaultkeepr-agent list                  ${isFr ? "# entrées dans le périmètre, jamais leurs valeurs" : "# entries in scope, never their values"}
vaultkeepr-agent run -- gh api user    ${isFr ? "# lance gh avec l'entrée autorisée dans son environnement" : "# run gh with the allowed entry in its environment"}`}</code>
        </pre>
        <Link
          href={docsHref("/docs/agent-cli")}
          className="inline-flex items-center gap-2 text-sm font-semibold text-vk-accent hover:underline"
        >
          {t("landing.cliCta")}
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    </section>
  );
}
