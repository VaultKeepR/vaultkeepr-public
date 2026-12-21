"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

// Entrance on first intersection: rise + fade, transform/opacity only.
// Honours prefers-reduced-motion and never hides content if JS fails
// (visible by default when scripting is unavailable).
export function Reveal({
  children,
  delay = 0,
}: {
  children: ReactNode;
  delay?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setShown(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setShown(true);
          io.disconnect();
        }
      },
      { threshold: 0.12 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      style={
        shown
          ? undefined
          : { opacity: 0, transform: "translateY(16px)", transitionDelay: `${delay}ms` }
      }
      className={
        shown
          ? "motion-in transition-[opacity,transform] duration-700 ease-out"
          : "motion-wait transition-[opacity,transform] duration-700 ease-out"
      }
    >
      {children}
    </div>
  );
}
