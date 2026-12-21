"use client";

import { useLocale } from "@/context/LocaleContext";
import { siteCopy } from "@/lib/siteCopy";

/**
 * "Works with" scrolling band (design spec §2.5). Two identical groups, the
 * second one aria-hidden, so translating the track by -50% loops seamlessly.
 * CSS only — no JS, no dependency. Under prefers-reduced-motion the duplicate
 * is hidden and the tags wrap statically.
 */
export function WorksWithMarquee() {
  const { locale } = useLocale();
  const copy = siteCopy[locale];

  const group = (dup: boolean) => (
    <div className={`vk-marquee-group${dup ? " vk-marquee-dup" : ""}`} aria-hidden={dup || undefined}>
      {/* 4 repetitions per group, as in the validated mockup */}
      {[0, 1, 2, 3].map((rep) =>
        copy.platforms.map(([name, detail]) => (
          <span className="vk-tag-mono" key={`${rep}-${name}`}>
            {name} <span>· {detail}</span>
          </span>
        )),
      )}
    </div>
  );

  return (
    <section className="vk-works" aria-label={copy.worksWith}>
      <div className="vk-container">
        <span className="vk-label vk-label--muted vk-works-label">{copy.worksWith}</span>
      </div>
      <div className="vk-marquee">
        <div className="vk-marquee-track">
          {group(false)}
          {group(true)}
        </div>
      </div>
    </section>
  );
}