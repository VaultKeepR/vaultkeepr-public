"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

/**
 * Runtime for the redesign's entrance animations (design spec §3):
 * `.js` gate, stagger `--d`, `vk-hero-go`, and one IntersectionObserver that
 * reveals each element once. Zero dependency.
 *
 * A tiny inline script in the root layout adds `.js` before the body parses so
 * `.vk-reveal` never flashes; this component only drives the state classes and
 * re-subscribes on client-side navigation (Next re-renders the tree, so the
 * elements observed on the previous route are gone).
 *
 * prefers-reduced-motion: everything is shown immediately, no observer.
 */
export function RevealRuntime() {
  const pathname = usePathname();

  useEffect(() => {
    const root = document.documentElement;
    root.classList.add("js");

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    // Stagger: +0.1s per direct child, exactly like the mockups.
    document.querySelectorAll<HTMLElement>("[data-stagger]").forEach((group) => {
      group.querySelectorAll<HTMLElement>(":scope > .vk-reveal").forEach((el, i) => {
        el.style.setProperty("--d", (i * 0.1).toFixed(2) + "s");
      });
    });

    // Replay the hero cascade on every navigation: drop the class, force a
    // reflow, then re-add it on the next frame so the transition runs.
    root.classList.remove("vk-hero-go");
    void root.offsetHeight;
    const raf = requestAnimationFrame(() => root.classList.add("vk-hero-go"));

    const els = document.querySelectorAll<HTMLElement>(".vk-reveal:not(.in)");
    if (!("IntersectionObserver" in window) || reduce) {
      els.forEach((el) => el.classList.add("in"));
      return () => cancelAnimationFrame(raf);
    }

    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("in");
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -40px 0px" },
    );
    els.forEach((el) => io.observe(el));

    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
    };
  }, [pathname]);

  return null;
}