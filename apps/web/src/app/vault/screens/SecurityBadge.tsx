"use client";

import { useMemo } from "react";
import { Shield } from "lucide-react";
import { Button } from "@vaultkeepr/ui";
import { analyzeVaultHealth, type VaultEntry } from "@vaultkeepr/core";
import { useVaultLocale } from "../i18n";

export function securityScoreTone(score: number): "success" | "warning" | "danger" {
  if (score >= 75) return "success";
  if (score >= 50) return "warning";
  return "danger";
}

const toneTextClass: Record<ReturnType<typeof securityScoreTone>, string> = {
  success: "text-vk-success",
  warning: "text-vk-warning",
  danger: "text-vk-destructive"
};

interface SecurityBadgeProps {
  entries: VaultEntry[];
  onOpenTools(): void;
}

export function SecurityBadge({ entries, onOpenTools }: SecurityBadgeProps) {
  const { t } = useVaultLocale();
  const score = useMemo(() => analyzeVaultHealth(entries).overallScore, [entries]);
  const tone = securityScoreTone(score);
  return (
    <Button
      type="button"
      data-testid="security-badge"
      onClick={onOpenTools}
      title={t("securityScoreLabel")}
      variant="secondary"
      className="flex px-3 py-2 text-left"
    >
      <Shield size={16} aria-hidden="true" className={toneTextClass[tone]} />
      <span className="text-xs font-medium text-vk-muted">{t("securityScoreLabel")}</span>
      <span className={`font-semibold ${toneTextClass[tone]}`}>{score}</span>
      <span className="text-xs text-vk-muted">/ 100</span>
    </Button>
  );
}
