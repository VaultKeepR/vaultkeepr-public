"use client";

import { useMemo, useEffect, useState } from "react";

const PARTICLE_COUNT = 28;

function Particle({ i }: {i: number;}) {
  const style = useMemo(() => {
    const size = 10 + i % 4 * 4;
    const left = `${(i * 5 + 8) % 95}%`;
    const top = `${(i * 9 + 3) % 95}%`;
    const delay = i * 0.5 % 6;
    const duration = 14 + i % 8;
    const opacity = 0.12 + i % 4 * 0.04;
    return {
      width: size,
      height: size,
      left,
      top,
      animationDelay: `${delay}s`,
      animationDuration: `${duration}s`,
      opacity
    };
  }, [i]);

  return (
    <div className="absolute animate-particle-float" style={style} aria-hidden>
      <svg
        viewBox="0 0 24 24"
        className="w-full h-full"
        fill="hsl(var(--primary))">

        <path d="M12 2L4 6v6c0 4 2.5 7 8 10 5.5-3 8-6 8-10V6l-8-4z" />
      </svg>
    </div>);

}

export function ParticleBackground() {
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    setIsMobile(window.matchMedia("(max-width: 768px)").matches);
  }, []);

  if (isMobile) {
    return (
      <div
        className="fixed inset-0 z-0 pointer-events-none bg-gradient-to-b from-[#0a0505] to-[#1a0a0a]"
        aria-hidden />);


  }

  return (
    <div
      className="fixed inset-0 z-0 overflow-hidden pointer-events-none"
      aria-hidden>

      {Array.from({ length: PARTICLE_COUNT }, (_, i) =>
      <Particle key={i} i={i} />
      )}
    </div>);

}
