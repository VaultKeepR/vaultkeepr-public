import { Shield } from "lucide-react";
import { useLocale } from "../../context/LocaleContext";








export function LoadingScreen() {
  const { t } = useLocale();
  return (
    <div className="lv-loading">
      <div className="lv-loading-glow" aria-hidden />
      <div className="lv-loading-logo" aria-hidden>
        <Shield size={32} strokeWidth={1.4} />
      </div>
      <div className="lv-loading-text">
        <p className="lv-loading-title">{t("onboarding.loadingVault")}</p>
        <p className="lv-loading-subtitle">{t("onboarding.loadingVaultDesc")}</p>
      </div>
      <div className="lv-loading-bar" aria-hidden>
        <div className="lv-loading-bar-fill" />
      </div>
    </div>);

}