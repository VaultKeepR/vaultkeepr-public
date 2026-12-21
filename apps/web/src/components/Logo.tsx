"use client";

type LogoProps = {className?: string;size?: number;};

export function Logo({ className = "", size = 36 }: LogoProps) {
  return (
    <span
      className={className}
      style={{ width: size, height: size, display: "inline-block", flexShrink: 0 }}
      aria-hidden>

      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 64 64"
        fill="none"
        style={{ width: "100%", height: "100%", display: "block" }}>

        <defs>
          <linearGradient id="vkg-sh-logo" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="hsl(0, 55%, 58%)" />
            <stop offset="100%" stopColor="hsl(0, 50%, 42%)" />
          </linearGradient>
        </defs>
        <rect width="64" height="64" rx="14" fill="url(#vkg-sh-logo)" />
        <path
          d="M32 12L16 20v12c0 10 7 18 16 22 9-4 16-12 16-22V20L32 12z"
          stroke="white"
          strokeWidth="2.5"
          strokeLinejoin="round"
          fill="none" />

        <circle cx="32" cy="30" r="5" stroke="white" strokeWidth="2.5" fill="none" />
        <path d="M32 35v8" stroke="white" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
    </span>);

}
