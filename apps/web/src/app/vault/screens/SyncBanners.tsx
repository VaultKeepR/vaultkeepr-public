"use client";

import { useEffect, useState } from "react";
import { AlertCircle, ShieldOff } from "lucide-react";
import { Banner } from "@vaultkeepr/ui";
import { useVaultLocale } from "../i18n";

export const EXPIRY_WARN_THRESHOLD_MS = 24 * 60 * 60 * 1000;

export type ExpiryBannerState = "hidden" | "warning" | "expired";

export function computeExpiryBannerState(
  visible: boolean,
  expiresAt: number | null,
  now: number
): ExpiryBannerState {
  if (!visible || expiresAt === null) return "hidden";
  if (now >= expiresAt) return "expired";
  if (expiresAt - now <= EXPIRY_WARN_THRESHOLD_MS) return "warning";
  return "hidden";
}

export function formatExpiryRemaining(expiresAt: number, now: number): string {
  const diff = expiresAt - now;
  if (diff <= 0) return "";
  const hours = Math.floor(diff / (1000 * 60 * 60));
  const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
  if (hours > 0) return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
  return `${minutes}m`;
}

export interface SyncConflictBannerProps {
  visible: boolean;
  onDismiss(): void;
}

export function SyncConflictBanner({ visible, onDismiss }: SyncConflictBannerProps) {
  const { t } = useVaultLocale();
  if (!visible) return null;
  return (
    <div data-testid="sync-conflict-banner" role="alert">
      <Banner tone="danger" className="flex-wrap">
        <AlertCircle size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">{t("syncConflictTitle")}</p>
          <p className="text-sm">{t("syncConflictBody")}</p>
        </div>
        <button
          type="button"
          data-testid="sync-conflict-dismiss"
          onClick={onDismiss}
          className="shrink-0 rounded-vk-sm border border-vk-border px-2 py-1 text-xs font-medium transition ease-vk hover:bg-vk-surface-hover"
        >
          {t("syncConflictDismiss")}
        </button>
      </Banner>
    </div>
  );
}

export interface SyncExpiryBannerProps {
  visible: boolean;
  expiresAt: number | null;
  onDismiss(): void;
}

export function SyncExpiryBanner({ visible, expiresAt, onDismiss }: SyncExpiryBannerProps) {
  const { t } = useVaultLocale();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(interval);
  }, []);

  const state = computeExpiryBannerState(visible, expiresAt, now);
  if (state === "hidden" || expiresAt === null) return null;

  const remaining = formatExpiryRemaining(expiresAt, now);
  const message =
    state === "expired"
      ? t("syncExpiryExpired")
      : t("syncExpiryExpiringSoon").replace("{time}", remaining);

  return (
    <div data-testid="sync-expiry-banner" role="status">
      <Banner tone={state === "expired" ? "danger" : "warning"} className="flex-wrap">
        <ShieldOff size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
        <p className="min-w-0 flex-1 text-sm">{message}</p>
        <button
          type="button"
          data-testid="sync-expiry-dismiss"
          onClick={onDismiss}
          className="shrink-0 rounded-vk-sm border border-vk-border px-2 py-1 text-xs font-medium transition ease-vk hover:bg-vk-surface-hover"
        >
          {t("syncExpiryDismiss")}
        </button>
      </Banner>
    </div>
  );
}
