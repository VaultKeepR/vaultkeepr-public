import Link from "next/link";
import type { Metadata } from "next";
import { APP_NAME } from "@/lib/branding";

export const metadata: Metadata = {
  title: "Page not found",
  description: "The page you are looking for does not exist.",
  robots: { index: false, follow: true }
};

export default function NotFound() {
  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        background:
        "radial-gradient(ellipse 80% 50% at 50% 20%, rgba(229, 87, 87, 0.08) 0%, transparent 60%), linear-gradient(168deg, #080505 0%, #0f0a0a 42%, #131010 65%, #050303 100%)",
        fontFamily: "var(--font-dm-sans), -apple-system, system-ui, sans-serif",
        color: "var(--vk-text, #f0e6e6)",
        padding: "24px",
        position: "relative",
        overflow: "hidden"
      }}>

      {}
      <div
        aria-hidden="true"
        style={{
          position: "absolute",
          inset: 0,
          opacity: 0.025,
          backgroundImage:
          "linear-gradient(rgba(255,255,255,0.5) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.5) 1px, transparent 1px)",
          backgroundSize: "60px 60px",
          maskImage:
          "radial-gradient(ellipse 50% 50% at 50% 45%, black 0%, transparent 70%)",
          WebkitMaskImage:
          "radial-gradient(ellipse 50% 50% at 50% 45%, black 0%, transparent 70%)"
        }} />


      {}
      <div
        aria-hidden="true"
        style={{
          position: "absolute",
          top: "15%",
          left: "50%",
          transform: "translateX(-50%)",
          width: 420,
          height: 420,
          borderRadius: "50%",
          background:
          "radial-gradient(circle, rgba(229, 87, 87, 0.06) 0%, transparent 70%)",
          filter: "blur(60px)",
          pointerEvents: "none"
        }} />


      <div
        style={{
          position: "relative",
          zIndex: 1,
          textAlign: "center",
          maxWidth: 520,
          animation: "vk-scale-in 0.6s cubic-bezier(0.16, 1, 0.3, 1) both"
        }}>

        {}
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            width: 72,
            height: 72,
            borderRadius: 20,
            background: "var(--vk-accent-soft, rgba(229, 87, 87, 0.12))",
            border: "1px solid rgba(229, 87, 87, 0.15)",
            marginBottom: 28
          }}>

          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="32"
            height="32"
            viewBox="0 0 24 24"
            fill="none"
            stroke="var(--vk-accent, #e55757)"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round">

            <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />
            <path d="m9.5 12.5 2 2 4-4" />
          </svg>
        </div>

        {}
        <div
          style={{
            fontSize: "clamp(6rem, 15vw, 9rem)",
            fontWeight: 800,
            lineHeight: 1,
            letterSpacing: "-0.04em",
            background:
            "linear-gradient(135deg, var(--vk-accent, #e55757) 0%, #ff8a8a 50%, var(--vk-accent, #e55757) 100%)",
            WebkitBackgroundClip: "text",
            WebkitTextFillColor: "transparent",
            marginBottom: 8,
            userSelect: "none"
          }}>

          404
        </div>

        {}
        <h1
          style={{
            fontSize: "1.375rem",
            fontWeight: 600,
            marginBottom: 12,
            letterSpacing: "-0.02em",
            color: "var(--vk-text, #f0e6e6)"
          }}>

          This page doesn&apos;t exist
        </h1>

        {}
        <p
          style={{
            color: "var(--vk-text-muted, #b5a8a8)",
            fontSize: "0.9375rem",
            lineHeight: 1.7,
            marginBottom: 36,
            maxWidth: 380,
            marginLeft: "auto",
            marginRight: "auto"
          }}>

          The URL you followed is broken or the page has been removed.
          Your vault is safe, nothing was compromised.
        </p>

        {}
        <div
          style={{
            display: "flex",
            gap: 12,
            justifyContent: "center",
            flexWrap: "wrap"
          }}>

          <Link
            href="/download"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              padding: "13px 28px",
              borderRadius: 14,
              background: "rgba(255, 255, 255, 0.04)",
              border: "1px solid var(--vk-border, rgba(255, 255, 255, 0.08))",
              color: "var(--vk-text, #f0e6e6)",
              fontWeight: 600,
              fontSize: "0.875rem",
              textDecoration: "none",
              transition: "all 0.2s ease"
            }}>

            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round">

              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="7 10 12 15 17 10" />
              <line x1="12" y1="15" x2="12" y2="3" />
            </svg>
            Download
          </Link>
        </div>

        {}
        <div
          style={{
            width: 40,
            height: 1,
            background: "var(--vk-border, rgba(255, 255, 255, 0.08))",
            margin: "40px auto 20px"
          }} />


        {}
        <p
          style={{
            fontSize: "0.6875rem",
            color: "rgba(181, 168, 168, 0.4)",
            letterSpacing: "0.08em",
            textTransform: "uppercase",
            fontWeight: 500
          }}>

          {APP_NAME} · Decentralized. Private. Yours.
        </p>
      </div>
    </div>);

}
