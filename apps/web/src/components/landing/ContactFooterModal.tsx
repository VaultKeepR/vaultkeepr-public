"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { useLocale } from "@/context/LocaleContext";

import { solvePow } from "@/lib/pow";

export function ContactFooterModal({ className }: {className?: string;} = {}) {
  const { t, locale } = useLocale();
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [honeypot, setHoneypot] = useState("");
  const [sending, setSending] = useState(false);
  const [status, setStatus] = useState<"idle" | "success" | "error">("idle");
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => setMounted(true), []);

  const reset = useCallback(() => {
    setName("");
    setEmail("");
    setMessage("");
    setHoneypot("");
    setStatus("idle");
    setErrorKey(null);
  }, []);

  useEffect(() => {
    if (!open) return;
    reset();
  }, [open, reset]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (sending) return;
    setSending(true);
    setStatus("idle");
    setErrorKey(null);
    try {

      const pow = await solvePow();

      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, message, website: honeypot, pow, locale })
      });
      const data = (await res.json().catch(() => ({}))) as {error?: string;};
      if (res.ok) {
        setStatus("success");
        return;
      }
      setStatus("error");
      setErrorKey(data.error ?? "unknown");
    } catch {
      setStatus("error");
      setErrorKey("network");
    } finally {
      setSending(false);
    }
  }

  const modal = open && mounted &&
  <div
    className="fixed inset-0 z-[100] flex items-center justify-center p-4"
    role="dialog"
    aria-modal="true"
    aria-labelledby="contact-modal-title">

      <button
      type="button"
      className="absolute inset-0 bg-black/70 backdrop-blur-sm"
      aria-label={t("landing.contactClose")}
      onClick={() => setOpen(false)} />

      <div
      ref={panelRef}
      className="relative z-[101] w-full max-w-md rounded-2xl border p-6 shadow-2xl max-h-[90vh] overflow-y-auto"
      style={{
        borderColor: "var(--vk-border)",
        background: "linear-gradient(165deg, rgba(26,18,18,0.98) 0%, rgba(21,14,14,0.96) 100%)",
        boxShadow: "0 24px 64px rgba(0,0,0,0.5)"
      }}
      onClick={(e) => e.stopPropagation()}>

        <div className="flex items-start justify-between gap-4 mb-4">
          <div>
            <h2 id="contact-modal-title" className="text-lg font-semibold" style={{ color: "var(--vk-text)" }}>
              {t("landing.contactTitle")}
            </h2>
            <p className="text-sm mt-1" style={{ color: "var(--vk-text-muted)" }}>
              {t("landing.contactIntro")}
            </p>
          </div>
          <button
          type="button"
          className="p-2 rounded-lg transition-colors hover:bg-white/5 shrink-0"
          style={{ color: "var(--vk-text-muted)" }}
          onClick={() => setOpen(false)}
          aria-label={t("landing.contactClose")}>

            <X className="w-5 h-5" strokeWidth={2} />
          </button>
        </div>

        {status === "success" ?
      <p className="text-sm py-4" style={{ color: "var(--vk-text-muted)" }}>
            {t("landing.contactSuccess")}
          </p> :

      <form onSubmit={onSubmit} className="space-y-4">
            <input
          type="text"
          name="website"
          tabIndex={-1}
          autoComplete="off"
          value={honeypot}
          onChange={(e) => setHoneypot(e.target.value)}
          className="absolute -left-[9999px] h-0 w-0 opacity-0 pointer-events-none"
          aria-hidden />

            <div>
              <label htmlFor="contact-name" className="block text-xs font-medium mb-1.5" style={{ color: "var(--vk-text-muted)" }}>
                {t("landing.contactName")}
              </label>
              <input
            id="contact-name"
            required
            autoComplete="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full rounded-xl h-11 px-3 text-sm focus:outline-none focus:ring-2"
            style={{ borderColor: "var(--vk-border)", background: "var(--vk-bg-subtle)", color: "var(--vk-text)", borderWidth: 1, borderStyle: "solid" }} />

            </div>
            <div>
              <label htmlFor="contact-email" className="block text-xs font-medium mb-1.5" style={{ color: "var(--vk-text-muted)" }}>
                {t("landing.contactEmail")}
              </label>
              <input
            id="contact-email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-xl h-11 px-3 text-sm focus:outline-none focus:ring-2"
            style={{ borderColor: "var(--vk-border)", background: "var(--vk-bg-subtle)", color: "var(--vk-text)", borderWidth: 1, borderStyle: "solid" }} />

            </div>
            <div>
              <label htmlFor="contact-message" className="block text-xs font-medium mb-1.5" style={{ color: "var(--vk-text-muted)" }}>
                {t("landing.contactMessage")}
              </label>
              <textarea
            id="contact-message"
            required
            rows={5}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            className="w-full rounded-xl px-3 py-2.5 text-sm resize-y min-h-[120px] focus:outline-none focus:ring-2 focus:ring-[var(--vk-border-focus)]"
            style={{ borderColor: "var(--vk-border)", background: "var(--vk-bg-subtle)", color: "var(--vk-text)", borderWidth: 1, borderStyle: "solid" }} />

            </div>
            {status === "error" &&
        <p className="text-sm text-vk-accent">
                {errorKey === "missing_resend" ?
          t("landing.contactResendError") :
          errorKey === "missing_inbox" || errorKey === "contact_unavailable" ?
          t("landing.contactInboxError") :
          errorKey === "invalid_email" ?
          t("landing.contactInvalidEmail") :
          errorKey === "required" ?
          t("landing.contactRequired") :
          t("landing.contactError")}
              </p>
        }
            <button
          type="submit"
          disabled={sending}
          className="w-full h-11 rounded-xl font-semibold border-0 transition-all hover:opacity-95 disabled:opacity-50"
          style={{
            background: "var(--vk-accent-solid)",
            color: "#fff"
          }}>
              {sending ? t("landing.contactSending") : t("landing.contactSubmit")}
            </button>
          </form>
      }

        {status === "success" &&
      <button
        type="button"
        className="w-full mt-4 rounded-xl h-11 text-sm font-medium border transition-all hover:opacity-90"
        style={{ borderColor: "var(--vk-border)", color: "var(--vk-text)", background: "transparent" }}
        onClick={() => setOpen(false)}>
            {t("landing.contactClose")}
          </button>
      }
      </div>
    </div>;


  return (
    <>
      <button
        type="button"
        className={className ?? "text-sm transition-all duration-150 hover:text-white bg-transparent border-0 cursor-pointer p-0 m-0 font-inherit text-left"}
        style={{ color: "var(--vk-text-muted)" }}
        onClick={() => setOpen(true)}>
        {t("landing.footerContact")}
      </button>
      {mounted && modal && createPortal(modal, document.body)}
    </>);

}
