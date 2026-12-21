"use client";

import { useEffect, useState } from "react";
import { Timer } from "lucide-react";
import { useLocale } from "@/context/LocaleContext";
import { resolveComingSoonDeadlineMs } from "@/lib/comingSoon";

function splitRemaining(ms: number) {
  if (ms <= 0) return { d: 0, h: 0, m: 0, s: 0 };
  const totalSec = Math.floor(ms / 1000);
  const s = totalSec % 60;
  const totalMin = Math.floor(totalSec / 60);
  const m = totalMin % 60;
  const totalHours = Math.floor(totalMin / 60);
  const h = totalHours % 24;
  const d = Math.floor(totalHours / 24);
  return { d, h, m, s };
}

export function ComingSoonCountdown() {
  const { t } = useLocale();
  const [deadline, setDeadline] = useState<number | null>(null);
  const [parts, setParts] = useState({ d: 0, h: 0, m: 0, s: 0 });
  const [ended, setEnded] = useState(false);

  useEffect(() => {
    setDeadline(resolveComingSoonDeadlineMs());
  }, []);

  useEffect(() => {
    if (deadline == null) return;
    const tick = () => {
      const diff = deadline - Date.now();
      if (diff <= 0) {
        setEnded(true);
        setParts({ d: 0, h: 0, m: 0, s: 0 });
        return;
      }
      setEnded(false);
      setParts(splitRemaining(diff));
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [deadline]);

  const cells: {value: number;label: string;}[] =
  deadline == null ?
  [
  { value: -1, label: t("landing.comingSoonUnitDays") },
  { value: -1, label: t("landing.comingSoonUnitHours") },
  { value: -1, label: t("landing.comingSoonUnitMinutes") },
  { value: -1, label: t("landing.comingSoonUnitSeconds") }] :

  [
  { value: parts.d, label: t("landing.comingSoonUnitDays") },
  { value: parts.h, label: t("landing.comingSoonUnitHours") },
  { value: parts.m, label: t("landing.comingSoonUnitMinutes") },
  { value: parts.s, label: t("landing.comingSoonUnitSeconds") }];


  const formatUnit = (index: number, value: number) => {
    if (value < 0) return "--";
    if (index === 0) return String(value);
    return String(value).padStart(2, "0");
  };

  return (
    <div className="w-full max-w-2xl mx-auto pt-8 sm:pt-10">
      <div
        className="flex items-center justify-center gap-2 mb-5 sm:mb-6"
        style={{ color: "var(--vk-text-muted)" }}>
        <Timer className="w-4 h-4 sm:w-[1.125rem] sm:h-[1.125rem] shrink-0" strokeWidth={2} aria-hidden />
        <span className="text-xs sm:text-sm font-medium tracking-wide uppercase">
          {t("landing.comingSoonCountdownTitle")}
        </span>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
        {cells.map(({ value, label }, index) =>
        <div
          key={label}
          className="rounded-xl border px-3 py-4 sm:py-5 text-center transition-[box-shadow] duration-300"
          style={{
            borderColor: "var(--vk-border)",
            background: "rgba(26, 18, 18, 0.72)",
            boxShadow: ended ? "none" : "0 0 0 1px rgba(212, 77, 77, 0.06), 0 8px 28px rgba(0,0,0,0.35)"
          }}>
            <div
            className="text-2xl sm:text-3xl md:text-4xl font-bold tabular-nums tracking-tight"
            style={{ color: "var(--vk-accent-hover)" }}>
              {formatUnit(index, value)}
            </div>
            <div className="mt-1.5 text-[0.65rem] sm:text-xs font-medium tracking-wide" style={{ color: "var(--vk-text-muted)" }}>
              {label}
            </div>
          </div>
        )}
      </div>
      {ended && deadline != null ?
      <p
        className="mt-6 text-sm sm:text-base text-center leading-relaxed max-w-md mx-auto"
        style={{ color: "var(--vk-text-muted)" }}>
          {t("landing.comingSoonLive")}
        </p> :
      null}
    </div>);

}