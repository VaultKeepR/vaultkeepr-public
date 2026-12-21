"use client";

import { useState } from "react";

// Share: X is the primary action (direct intent URL, no widget JS),
// copy-link is the secondary fallback.
export function ShareBar({ url, title, lang = "en" }: { url: string; title: string; lang?: string }) {
  const [copied, setCopied] = useState(false);
  const fr = lang === "fr";
  const u = encodeURIComponent(url);
  const t = encodeURIComponent(title);

  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <button
        type="button"
        onClick={() => {
          // <button> instead of <a href>: Brave/Fanboy social filters hide intent links
          window.open(`https://twitter.com/intent/tweet?url=${u}&text=${t}`, "_blank", "noopener,noreferrer");
        }}
        className="flex items-center gap-2 rounded-md bg-[#e55757] px-4 py-2 font-semibold text-white hover:bg-[#c94a4a] transition-colors">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
          <path d="M18.9 1.15h3.68l-8.04 9.19L24 22.85h-7.4l-5.8-7.59-6.64 7.59H.47l8.6-9.83L0 1.15h7.59l5.24 6.93 6.07-6.93Zm-1.29 19.5h2.04L6.49 3.24H4.3l13.31 17.4Z" />
        </svg>
        {fr ? "Partager sur X" : "Share on X"}
      </button>
      <button
        type="button"
        onClick={() => {
          navigator.clipboard?.writeText(url).then(
            () => {
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            },
            () => {},
          );
        }}
        className="rounded-md border border-white/10 px-4 py-2 text-xs text-[#C7B5AC] hover:border-[#e55757] hover:text-[#e55757] transition-colors">
        {copied ? (fr ? "Lien copié ✓" : "Link copied ✓") : fr ? "Copier le lien" : "Copy link"}
      </button>
    </div>
  );
}
