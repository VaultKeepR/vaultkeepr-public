"use client";

import { useMemo } from "react";
import { Badge, EmptyState } from "@vaultkeepr/ui";
import { ShieldCheck } from "lucide-react";
import { analyzeVaultHealth, type VaultEntry } from "@vaultkeepr/core";
import { useVaultLocale } from "../i18n";
import { securityScoreTone } from "./SecurityBadge";
import { PANIC_BLUR_CLASS, useSettings } from "./settingsStore";

const toneClass: Record<ReturnType<typeof securityScoreTone>, string> = {
  success: "text-vk-success",
  warning: "text-vk-warning",
  danger: "text-vk-destructive"
};

interface HealthPanelProps {
  entries: VaultEntry[];
}

export function HealthPanel({ entries }: HealthPanelProps) {
  const { t } = useVaultLocale();
  const { settings } = useSettings();
  const blurClass = settings.panicMode ? PANIC_BLUR_CLASS : "";
  const report = useMemo(() => analyzeVaultHealth(entries), [entries]);
  const flagged = report.entries.filter(
    (item) => item.score < 50 || item.reusedWith.length > 0 || item.expired
  ).length;
  const issueEntries = report.entries
    .filter((item) => item.issues.length > 0)
    .sort((a, b) => a.score - b.score);

  const scoreColor = toneClass[securityScoreTone(report.overallScore)];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-vk-text">{t("healthTitle")}</h2>
        <Badge tone={flagged > 0 ? "danger" : "success"}>{flagged}</Badge>
      </div>
      <div data-testid="health-score" className="flex items-baseline gap-2">
        <span className={`text-3xl font-bold ${scoreColor}`}>{report.overallScore}</span>
        <span className="text-xs text-vk-muted">/ 100</span>
        <span className="text-xs text-vk-muted">{t("healthScore")}</span>
      </div>
      <div className="flex gap-2">
        <div className="flex-1 rounded-vk-sm border border-vk-border bg-vk-surface p-2 text-center">
          <span className="block text-lg font-semibold text-vk-warning">
            {report.stats.critical + report.stats.weak}
          </span>
          <span className="block text-xs text-vk-muted">{t("weakPasswords")}</span>
        </div>
        <div className="flex-1 rounded-vk-sm border border-vk-border bg-vk-surface p-2 text-center">
          <span className="block text-lg font-semibold text-vk-warning">{report.stats.reused}</span>
          <span className="block text-xs text-vk-muted">{t("reusedPasswords")}</span>
        </div>
      </div>
      {issueEntries.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {issueEntries.map((item) => (
            <li
              key={item.entryId}
              tabIndex={0}
              className="group rounded-vk-sm border border-vk-border bg-vk-surface p-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className={`truncate text-sm font-medium text-vk-text ${blurClass}`}>
                  {item.url || item.username}
                </span>
                <span
                  className={`text-xs font-semibold ${
                    item.strength === "critical"
                      ? "text-vk-destructive"
                      : item.strength === "weak"
                        ? "text-vk-warning"
                        : "text-vk-muted"
                  }`}
                >
                  {item.score}
                </span>
              </div>
              {item.username ? (
                <span className={`block truncate text-xs text-vk-muted ${blurClass}`}>{item.username}</span>
              ) : null}
              <ul className="mt-1 flex flex-col gap-0.5">
                {item.issues.map((issue, index) => (
                  <li key={index} className="text-xs text-vk-muted">
                    {issue}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState icon={<ShieldCheck size={20} />} title={t("healthAllGood")} />
      )}
    </div>
  );
}