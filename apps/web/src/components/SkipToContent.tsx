"use client";



import { useEffect, useState } from "react";





export function SkipToContent({ targetId = "main-content" }: {targetId?: string;}) {
  const [label, setLabel] = useState("Skip to content");
  useEffect(() => {
    if (document.documentElement.lang === "fr") setLabel("Aller au contenu");
  }, []);
  return (
    <a
      href={`#${targetId}`}
      className="skip-to-content"
      style={{
        position: "fixed",
        top: -999,
        left: 16,
        zIndex: 99999,
        padding: "12px 24px",
        // #c62828 keeps white text above the 4.5:1 contrast floor (a11y).
        background: "var(--vk-skip-bg, #c62828)",
        color: "white",
        borderRadius: 8,
        fontSize: 14,
        fontWeight: 600,
        textDecoration: "none",
        transition: "top 0.2s ease",
        boxShadow: "0 4px 24px rgba(0,0,0,0.4)"
      }}
      onFocus={(e) => {
        e.currentTarget.style.top = "16px";
      }}
      onBlur={(e) => {
        e.currentTarget.style.top = "-999px";
      }}>
      {label}
    </a>);

}