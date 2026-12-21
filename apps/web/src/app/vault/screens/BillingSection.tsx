"use client";

import { useCallback, useEffect, useState } from "react";
import { CreditCard, ExternalLink, RefreshCw } from "lucide-react";
import { Button, buttonVariants, cn, SectionHeader, useToasts } from "@vaultkeepr/ui";
import { useVault } from "@/lib/vault-web/useVault";
import { vaultApiBase } from "@/lib/vault-web/vaultApiBase";
import { useVaultLocale, type VaultMessageKey } from "../i18n";

interface BillingLicense {
  licenseKey: string;
  tier: string;
  billing: string | null;
  premiumUntil: string;
  createdAt: string;
  hasSubscription: boolean;
  devices: number;
  maxDevices: number | null;
}

const TIER_LABELS: Record<string, string> = {
  free: "Free",
  premium: "Premium",
  cloud_pro: "Cloud Pro",
  ultimate: "Ultimate"
};

function authQuery(wallet: string, signature: string, message: string): string {
  return `wallet=${encodeURIComponent(wallet)}&signature=${encodeURIComponent(signature)}&message=${encodeURIComponent(message)}`;
}

export function BillingSection() {
  const { t } = useVaultLocale();
  const { walletAddress, signWalletAuth } = useVault();
  const { push } = useToasts();
  const [licenses, setLicenses] = useState<BillingLicense[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<VaultMessageKey | null>(null);
  const [portalBusy, setPortalBusy] = useState(false);

  const load = useCallback(async () => {
    if (!walletAddress) {
      setLicenses(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const auth = await signWalletAuth();
      if (!auth) throw new Error("billingWalletRequired");
      const res = await fetch(`${vaultApiBase()}/api/premium/billing?${authQuery(auth.wallet, auth.signature, auth.message)}`);
      if (!res.ok) throw new Error("billingError");
      const data = (await res.json()) as { licenses: BillingLicense[] };
      setLicenses(data.licenses);
    } catch (e) {
      setError(e instanceof Error && e.message === "billingWalletRequired" ? "billingWalletRequired" : "billingError");
      setLicenses(null);
    } finally {
      setLoading(false);
    }
  }, [walletAddress, signWalletAuth]);

  useEffect(() => {
    void load();
  }, [load]);

  const openPortal = async (licenseKey?: string) => {
    if (!walletAddress || portalBusy) return;
    setPortalBusy(true);
    setError(null);
    try {
      const auth = await signWalletAuth();
      if (!auth) throw new Error("billingWalletRequired");
      const res = await fetch(`${vaultApiBase()}/api/premium/billing`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          walletAddress: auth.wallet,
          signature: auth.signature,
          message: auth.message,
          ...(licenseKey ? { licenseKey } : {}),
          returnUrl: "/vault?panel=settings"
        })
      });
      const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        throw new Error(data.error || "billingPortalError");
      }
      window.location.assign(data.url);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "";
      setError(msg === "billingWalletRequired" ? "billingWalletRequired" : msg.includes("client Stripe") ? "billingNoCustomer" : "billingPortalError");
    } finally {
      setPortalBusy(false);
    }
  };

  if (!walletAddress) {
    return (
      <div className="flex flex-col gap-2">
        <SectionHeader title={t("billingTitle")} />
        <p className="text-sm text-vk-muted">{t("billingWalletRequired")}</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <SectionHeader
        title={t("billingTitle")}
        action={
          <Button
            type="button"
            data-testid="billing-refresh"
            aria-label={t("billingTitle")}
            onClick={() => {
              void load();
            }}
            variant="ghost"
            size="icon"
          >
            <RefreshCw size={14} />
          </Button>
        }
      />
      {error ? (
        <p role="alert" data-testid="billing-error" className="text-sm text-vk-destructive">
          {t(error)}
        </p>
      ) : null}
      {loading && !licenses ? <p className="text-sm text-vk-muted">{t("billingLoading")}</p> : null}
      {licenses && licenses.length === 0 ? (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-vk-muted">{t("billingEmpty")}</p>
          <a
            href="/premium"
            data-testid="billing-upgrade"
            className={cn(buttonVariants(), "w-fit")}
            style={{ boxShadow: "0 4px 16px var(--vk-accent-glow)" }}
          >
            {t("billingUpgrade")}
          </a>
        </div>
      ) : null}
      {licenses && licenses.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {licenses.map((license) => (
            <li key={license.licenseKey} data-testid={`billing-license-${license.licenseKey}`}>
              <div className="flex flex-col gap-2 rounded-vk-sm border border-vk-border bg-vk-surface px-3 py-2.5">
                <div className="flex items-center gap-2">
                  <CreditCard size={14} className="shrink-0 text-vk-muted" />
                  <span className="text-sm font-semibold text-vk-text">
                    {TIER_LABELS[license.tier] ?? license.tier}
                  </span>
                  {license.billing ? (
                    <span className="rounded-vk-sm border border-vk-border px-2 py-0.5 text-xs font-medium text-vk-muted">
                      {t(license.billing === "month" ? "billingMonthly" : "billingYearly")}
                    </span>
                  ) : null}
                  <span className="min-w-0 flex-1" />
                  <Button
                    type="button"
                    data-testid={`billing-portal-${license.licenseKey}`}
                    disabled={portalBusy}
                    onClick={() => void openPortal(license.licenseKey)}
                    variant="outline"
                    size="xs"
                    className="flex shrink-0 gap-1.5 px-2.5"
                  >
                    <ExternalLink size={12} />
                    {t("billingManage")}
                  </Button>
                </div>
                <div className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-xs">
                  <span className="text-vk-muted">{t("billingLicenseKeyLabel")}</span>
                  <span className="min-w-0 break-all font-mono text-vk-text">{license.licenseKey}</span>
                  <span className="text-vk-muted">{t("billingValidUntil")}</span>
                  <span className="text-vk-text">{license.premiumUntil}</span>
                  <span className="text-vk-muted">{t("billingDevices")}</span>
                  <span className="text-vk-text">
                    {license.devices}
                    {license.maxDevices ? ` / ${license.maxDevices}` : ""}
                  </span>
                </div>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
