import { Shield, Plus, Smartphone, ShieldCheck, Sparkles } from "lucide-react";
import { useState } from "react";
import { useLocale } from "../../context/LocaleContext";
import { toast } from "sonner";
import { sendMessage } from "../../lib/chromeMessaging";

type LockScreen = "landing" | "create" | "unlock";

interface LandingScreenProps {
  onNavigate: (screen: LockScreen) => void;
  hasLocalBackup?: boolean;
}









export function LandingScreen({ onNavigate }: LandingScreenProps) {
  const { t, locale, setLocale } = useLocale();
  const [logoFailed, setLogoFailed] = useState(false);
  const [demoBusy, setDemoBusy] = useState(false);

  const handleDemoVault = async () => {
    if (demoBusy) return;
    setDemoBusy(true);
    try {
      const res = await sendMessage<{ ok?: boolean; error?: string; entryCount?: number }>({ type: "CREATE_DEMO_VAULT" });
      if (res?.ok) {
        toast.success(`${res.entryCount ?? 9} entries loaded`);
        window.location.reload();
      } else {
        toast.error(res?.error || "Demo vault failed");
      }
    } catch (e) {
      toast.error((e as Error)?.message || "Demo vault failed");
    } finally {
      setDemoBusy(false);
    }
  };

  const logoUrl =
  typeof chrome !== "undefined" && chrome.runtime?.getURL ?
  chrome.runtime.getURL("icons/shield.svg") :
  "/icons/shield.svg";

  return (
    <div className="lv-landing">
      <div className="lv-landing-glow" aria-hidden />

      <div className="lv-landing-lang-toggle">
        <button
          type="button"
          className={`lv-lang-btn ${locale === "en" ? "lv-lang-btn--active" : ""}`}
          onClick={() => setLocale("en")}>
          
          EN
        </button>
        <button
          type="button"
          className={`lv-lang-btn ${locale === "fr" ? "lv-lang-btn--active" : ""}`}
          onClick={() => setLocale("fr")}>
          
          FR
        </button>
      </div>

      <div className="lv-landing-hero">
        {logoUrl && !logoFailed ?
        <img
          src={logoUrl}
          alt="VaultKeepR"
          width={72}
          height={72}
          className="lv-landing-logo"
          onError={() => setLogoFailed(true)} /> :


        <div className="lv-landing-logo lv-landing-logo--fallback" aria-hidden>
            <Shield size={36} strokeWidth={1.3} />
          </div>
        }
        <h1 className="lv-landing-name">VaultKeepR</h1>
        <p className="lv-landing-tagline">
          {t("onboarding.noVaultYet")}
        </p>
        <p className="lv-landing-tagline-sub">
          {t("onboarding.noVaultYetDesc")}
        </p>
      </div>

      <div className="lv-landing-ctas">
        <button
          id="tour-btn-create-vault"
          type="button"
          className="lv-cta lv-cta--primary lv-cta--big"
          onClick={() => onNavigate("create")}>
          
          <span className="lv-cta-icon lv-cta-icon--accent">
            <Plus size={20} strokeWidth={2.5} />
          </span>
          <span className="lv-cta-label">
            {t("onboarding.landingCreateBtn")}
          </span>
        </button>

        <button
          type="button"
          className="lv-cta lv-cta--secondary"
          onClick={() => onNavigate("unlock")}>
          
          <span className="lv-cta-label">
            {t("onboarding.landingUnlockBtn")}
          </span>
        </button>

        {process.env.NODE_ENV !== "production" && (
        <button
          type="button"
          className="lv-cta lv-cta--ghost"
          onClick={handleDemoVault}
          disabled={demoBusy}
          style={{ marginTop: 4, display: "flex", alignItems: "center", justifyContent: "center", gap: 6, flexDirection: "column", padding: "10px 14px", lineHeight: 1.35 }}>
          
          <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <Sparkles size={14} />
            <span className="lv-cta-label">
              {demoBusy ? t("common.loading") : t("onboarding.landingDemoBtn")}
            </span>
          </span>
          <span className="lv-cta-label" style={{ fontSize: 11, fontWeight: 400, opacity: 0.72 }}>
            {t("onboarding.landingDemoDesc")}
          </span>
        </button>
        )}
      </div>

      <div className="lv-landing-footer-links">
        <button
          type="button"
          className="lv-landing-sync-link"
          onClick={() => {
            onNavigate("unlock");
            try {
              sessionStorage.setItem("vk-auto-device-sync", "1");
            } catch {}
          }}>
          
          <Smartphone size={13} strokeWidth={2} />
          {t("onboarding.landingDeviceSync")}
        </button>

        <span className="lv-landing-dot" aria-hidden>·</span>

        <button
          type="button"
          className="lv-landing-sync-link"
          onClick={() => {
            onNavigate("unlock");
            try {
              sessionStorage.setItem("vk-auto-fragmented-recovery", "1");
            } catch {}
          }}>
          
          <ShieldCheck size={13} strokeWidth={2} />
          {t("fragmented.recoveryTitle")}
        </button>
      </div>
    </div>);

}