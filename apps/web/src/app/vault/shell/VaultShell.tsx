"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Lock } from "lucide-react";
import { Badge, Button } from "@vaultkeepr/ui";
import { Crown } from "lucide-react";
import { useVault } from "@/lib/vault-web/useVault";
import { useVaultLocale, type VaultMessageKey } from "../i18n";
import { PANELS, type PanelId } from "./nav";
import { PanelErrorBoundary } from "./PanelErrorBoundary";

function useIsDesktop(): boolean {
  const [isDesktop, setIsDesktop] = useState(
    () => typeof window !== "undefined" && window.matchMedia("(min-width: 768px)").matches
  );

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const update = () => setIsDesktop(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  return isDesktop;
}

function navTestId(id: PanelId): string {
  if (id === "cloud") return "open-cloud";
  if (id === "tools") return "open-tools";
  return `nav-${id}`;
}

interface VaultShellProps {
  panel: PanelId;
  onPanelChange(panel: PanelId): void;
  children: ReactNode;
  syncSlot: ReactNode;
  premiumTierLabel: string | null;
}

export function VaultShell({ panel, onPanelChange, children, syncSlot, premiumTierLabel }: VaultShellProps) {
  const { lock } = useVault();
  const { t } = useVaultLocale();
  const isDesktop = useIsDesktop();

  const navButtons = (variant: "sidebar" | "mobile") =>
    PANELS.map((p) => {
      const Icon = p.icon;
      const active = panel === p.id;
      return (
        <button
          key={p.id}
          type="button"
          data-testid={navTestId(p.id)}
          onClick={() => onPanelChange(p.id)}
          aria-current={active ? "page" : undefined}
          className={`vk-nav-item ${active ? "vk-nav-item-active" : ""} ${
            variant === "sidebar"
              ? "w-full text-sm font-medium"
              : "min-w-[3.25rem] flex-1 flex-col justify-center gap-0.5 px-1 py-1.5 text-xs font-medium"
          }`}
        >
          <Icon size={variant === "sidebar" ? 16 : 18} />
          <span className="truncate">{t(p.labelKey as VaultMessageKey)}</span>
        </button>
      );
    });

  return (
    <main data-testid="vault-main" className="flex h-dvh overflow-hidden bg-vk-bg text-vk-text">
      {isDesktop ? (
        <aside className="vk-glass hidden w-64 shrink-0 flex-col border-l-0 border-y-0 p-4 md:flex">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/logos/vaultkeepr-shield.svg" alt="" width={22} height={22} className="shrink-0" />
              <span className="text-sm font-semibold tracking-tight text-vk-text">VaultKeepR</span>
            </div>
            {premiumTierLabel ? (
              <Badge tone="accent" className="gap-1">
                <Crown size={10} />
                {premiumTierLabel}
              </Badge>
            ) : null}
          </div>
          <nav className="mt-3 flex flex-col gap-1">{navButtons("sidebar")}</nav>
          <Button
            type="button"
            onClick={lock}
            data-testid="lock-vault"
            variant="secondary"
            className="mt-auto flex"
          >
            <Lock size={16} />
            {t("lockButton")}
          </Button>
        </aside>
      ) : null}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="vk-glass flex items-center justify-end gap-2 border-x-0 border-t-0 px-4 py-2">
          {syncSlot}
        </header>
        <div
          data-testid="vault-shell"
          className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto pb-16 md:pb-0"
        >
          <PanelErrorBoundary panel={panel}>{children}</PanelErrorBoundary>
        </div>
      </div>
      {isDesktop ? null : (
        <nav className="vk-glass fixed inset-x-0 bottom-0 z-40 flex overflow-x-auto border-x-0 border-b-0 px-2 py-1 md:hidden">
          {navButtons("mobile")}
          <button
            type="button"
            onClick={lock}
            data-testid="lock-vault"
            className="vk-nav-item min-w-[3.25rem] flex-1 flex-col justify-center gap-0.5 px-1 py-1.5 text-xs font-medium"
          >
            <Lock size={18} />
            <span className="truncate">{t("lockButton")}</span>
          </button>
        </nav>
      )}
    </main>
  );
}
