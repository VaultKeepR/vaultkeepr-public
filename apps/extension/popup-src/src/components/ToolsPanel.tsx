import { Zap, Shield, Key, Globe, ShieldCheck, BrainCircuit, Lock, Cloud, FolderOpen, Bot } from "lucide-react";
import { useLocale } from "../context/LocaleContext";

interface Props {
  onNavigate: (target: "generator" | "health" | "breach" | "dapps" | "badge" | "autotag" | "share" | "cloud" | "docs" | "mandate") => void;
}

export function ToolsPanel({ onNavigate }: Props) {
  const { t, locale } = useLocale();

  const tools = [
  {
    id: "generator" as const,
    icon: <Zap size={22} strokeWidth={2} />,
    title: t("generator.title"),
    desc: t("generator.desc") || "Génère des mots de passe forts et personnalisés",
    color: "var(--vk-accent)",
    bg: "rgba(227,106,100,0.08)",
    border: "rgba(227,106,100,0.2)"
  },
  {
    id: "health" as const,
    icon: <Shield size={22} strokeWidth={2} />,
    title: t("security.passwordHealth"),
    desc: t("security.passwordHealthDesc") || "Audit de la robustesse de vos mots de passe",
    color: "var(--vk-accent)",
    bg: "rgba(227,106,100,0.08)",
    border: "rgba(227,106,100,0.2)"
  },
  {
    id: "breach" as const,
    icon: <Key size={22} strokeWidth={2} />,
    title: t("security.breachScanner"),
    desc: t("security.breachScannerDesc") || "Vérifie si vos identifiants ont été compromis",
    color: "var(--vk-accent)",
    bg: "rgba(227,106,100,0.08)",
    border: "rgba(227,106,100,0.2)"
  },
  {
    id: "autotag" as const,
    icon: <BrainCircuit size={22} strokeWidth={2} />,
    title: locale === "fr" ? "Auto-Tag IA" : "AI Auto-Tag",
    desc: locale === "fr" ?
    "Catégorisez automatiquement vos entrées avec l'IA" :
    "Automatically categorize your vault entries using AI",
    color: "var(--vk-accent)",
    bg: "rgba(227,106,100,0.08)",
    border: "rgba(227,106,100,0.2)"
  },
  {
    id: "dapps" as const,
    icon: <Globe size={22} strokeWidth={2} />,
    title: t("dapps.title") || "dApp Tracking",
    desc: t("dapps.settingsDesc") || "Gérer les connexions dApp",
    color: "var(--vk-accent)",
    bg: "rgba(227,106,100,0.08)",
    border: "rgba(227,106,100,0.2)"
  },
  {
    id: "badge" as const,
    icon: <ShieldCheck size={22} strokeWidth={2} />,
    title: t("securityBadge.title") || "Security Badge",
    desc: locale === "fr" ? "Badge de sécurité calculé depuis la santé de votre coffre" : "Security badge computed from your vault health",
    color: "var(--vk-accent)",
    bg: "rgba(227,106,100,0.08)",
    border: "rgba(227,106,100,0.2)"
  },
  {
    id: "share" as const,
    icon: <Lock size={22} strokeWidth={2} />,
    title: t("tabs.share"),
    desc: t("toolsPanel.shareDesc"),
    color: "var(--vk-accent)",
    bg: "rgba(227,106,100,0.08)",
    border: "rgba(227,106,100,0.2)"
  },
  {
    id: "cloud" as const,
    icon: <Cloud size={22} strokeWidth={2} />,
    title: t("tabs.cloud"),
    desc: t("toolsPanel.cloudDesc"),
    color: "var(--vk-accent)",
    bg: "rgba(227,106,100,0.08)",
    border: "rgba(227,106,100,0.2)"
  },
  {
    id: "docs" as const,
    icon: <FolderOpen size={22} strokeWidth={2} />,
    title: t("tabs.secureDocs"),
    desc: t("toolsPanel.docsDesc"),
    color: "var(--vk-accent)",
    bg: "rgba(227,106,100,0.08)",
    border: "rgba(227,106,100,0.2)"
  },
  {
    id: "mandate" as const,
    icon: <Bot size={22} strokeWidth={2} />,
    title: t("agentMandate.title"),
    desc: locale === "fr" ?
    "Émettez un mandat d'agent à partir de l'URI du terminal" :
    "Issue an agent mandate from the terminal URI",
    color: "var(--vk-accent)",
    bg: "rgba(227,106,100,0.08)",
    border: "rgba(227,106,100,0.2)"
  }];


  return (
    <div className="tools-panel">
      <div className="tools-panel-header">
        <h2 className="tools-panel-title">{t("tabs.tools")}</h2>
      </div>
      <div className="tools-panel-list">
        {tools.map((tool) =>
        <button
          key={tool.id}
          type="button"
          className="tool-card"
          onClick={() => onNavigate(tool.id)}>
          
            <span className="tool-card-icon" style={{ color: tool.color, background: tool.bg, borderColor: tool.border }}>
              {tool.icon}
            </span>
            <span className="tool-card-content">
              <span className="tool-card-title">{tool.title}</span>
              <span className="tool-card-desc">{tool.desc}</span>
            </span>
            <svg className="tool-card-arrow" width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M6 3l5 5-5 5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
        )}
      </div>
    </div>);

}