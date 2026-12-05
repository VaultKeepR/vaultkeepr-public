import { Lock, Clock, Zap, Crown } from "lucide-react";
import { useLocale } from "../context/LocaleContext";

export type TabId = "vault" | "totp" | "tools";

interface Tab {
  id: TabId;
  icon: React.ReactNode;
  labelKey: string;
  premium?: boolean;
}

const TABS: Tab[] = [
{ id: "vault", icon: <Lock size={20} strokeWidth={2} />, labelKey: "tabs.vault" },
{ id: "totp", icon: <Clock size={20} strokeWidth={2} />, labelKey: "tabs.totp", premium: true },
{ id: "tools", icon: <Zap size={20} strokeWidth={2} />, labelKey: "tabs.tools" }];


interface Props {
  active: TabId;
  onChange: (tab: TabId) => void;
  isPremium?: boolean;
}

export function BottomTabBar({ active, onChange, isPremium = false }: Props) {
  const { t } = useLocale();

  return (
    <nav className="bottom-tab-bar" aria-label={t("common.mainNav")}>
      {TABS.map((tab) => {
        const isActive = tab.id === active;
        return (
          <button
            key={tab.id}
            type="button"
            className={`bottom-tab${isActive ? " active" : ""}`}
            onClick={() => onChange(tab.id)}
            aria-label={t(tab.labelKey) || tab.id}
            aria-current={isActive ? "page" : undefined}>
            
            <span className="bottom-tab-icon">
              {tab.icon}
              {tab.premium && isPremium &&
              <span className="bottom-tab-badge" aria-hidden>
                  <Crown size={8} strokeWidth={2.5} />
                </span>
              }
            </span>
            <span
              className={
              "bottom-tab-label"
              }>
              
              {t(tab.labelKey)}
            </span>
          </button>);

      })}
    </nav>);

}