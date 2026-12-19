import { useEffect, useState, useCallback, useRef } from "react";
import { Plus, Settings, Save, Crown, KeyRound, CreditCard, FileText, Wallet, User } from "lucide-react";
import { BottomTabBar, type TabId } from "./BottomTabBar";
import { VaultPanel } from "./VaultPanel";
import { ToolsPanel } from "./ToolsPanel";
import { DetailPane } from "./DetailPane";
import { AddForm } from "./AddForm";
import { EditForm } from "./EditForm";

import { IdentityForm } from "./IdentityForm";
import { GeneratorPanel } from "./GeneratorPanel";
import { CommandPalette } from "./CommandPalette";
import { SecureDocumentsPanel } from "./SecureDocumentsPanel";
import { CloudPanel } from "./CloudPanel";
import { QuickSharePanel } from "./QuickSharePanel";
import TOTPPanel from "./TOTPPanel";
import { SettingsView } from "./SettingsView";
import { SaveBanner } from "./SaveBanner";
import { SaveFeedback } from "./SaveFeedback";
import { SyncConflictBanner } from "./SyncConflictBanner";
import { PassageReadOnlyLine } from "./PassageReadOnlyLine";
import { WalletSignOverlay } from "./WalletSignOverlay";
import { PasswordHealthPanel } from "./PasswordHealthPanel";
import { BreachScannerPanel } from "./BreachScannerPanel";
import { DAppsPanel } from "./DAppsPanel";
import { SecurityBadgePanel } from "./SecurityBadgePanel";
import { AutoTagPanel } from "./AutoTagPanel";
import { AgentMandatePanel } from "./AgentMandatePanel";
import { useVault } from "../context/VaultContext";
import { useLocale } from "../context/LocaleContext";
import { usePremium } from "../hooks/usePremium";
import { useIpfsSave } from "../hooks/useIpfsSave";
import { useDemoMode } from "../context/DemoContext";

import { createPortal } from "react-dom";
import { toast } from "sonner";
import { sendMessage } from "../lib/chromeMessaging";

type SubView = "vault" | "detail" | "tools" | "generator" | "health" | "breach" | "dapps" | "badge" | "autotag" | "share" | "cloud" | "docs" | "mandate";

export function UnlockedLayout() {
  const {
    addFormOpen, editFormOpen, editEntryId, identityFormOpen,
    runSilentIpfsBackgroundPoll, settingsOpen, generatorOverlayOpen,
    setGeneratorOverlayOpen, documentsOpen,
    setSelectedEntryId, selectedEntryId,
    beginAddLogin, beginAddIdentity, beginSettings,
    isPremium: vaultIsPremium, address

  } = useVault();

  const { t } = useLocale();
  const { isPremium } = usePremium(address || undefined);
  const { isDemoMode, setIsDemoMode } = useDemoMode();
  const {
    ipfsSaveOpen, setIpfsSaveOpen, ipfsSavePassword, setIpfsSavePassword,
    ipfsSaving, extensionConnected, ipfsSaveInputRef, openIpfsSave, doIpfsSave,
    signOverlay, closeSignOverlay
  } = useIpfsSave();

  const [activeTab, setActiveTab] = useState<TabId>("vault");
  const [subView, setSubView] = useState<SubView>("vault");
  const [cmdPaletteOpen, setCmdPaletteOpen] = useState(false);
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const addMenuRef = useRef<HTMLDivElement>(null);


  useEffect(() => {
    runSilentIpfsBackgroundPoll();
    const id = setInterval(runSilentIpfsBackgroundPoll, 10_000);
    return () => clearInterval(id);
  }, [runSilentIpfsBackgroundPoll]);


  useEffect(() => {
    sendMessage<{state?: "saved" | "pending" | "failed";ok?: boolean;cid?: string;error?: string;ts?: number;}>({ type: "GET_LAST_UPLOAD_STATUS" }).
    then((status) => {
      if (!status) return;
      const age = Date.now() - (status.ts || 0);
      if (age > 30000) return;
      const state = status.state || (status.ok ? "saved" : "failed");
      if (state === "saved") toast.success(t("header.savedOnIpfs") + " " + (status.cid ?? "—"));
      else if (state === "failed") toast.error(status.error || t("header.uploadFailed"));
    }).catch(() => {});
  }, [t]);


  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {e.preventDefault();setCmdPaletteOpen((v) => !v);}
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, []);


  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (!addMenuRef.current?.contains(e.target as Node)) setAddMenuOpen(false);
    };
    document.addEventListener("click", handler);
    return () => document.removeEventListener("click", handler);
  }, []);

  const handleTabChange = useCallback((tab: TabId) => {
    setActiveTab(tab);
    setSubView("vault");
    setSelectedEntryId(null);
  }, [setSelectedEntryId]);

  const handleSelectEntry = useCallback((id: string) => {
    setSelectedEntryId(id);
    setSubView("detail");
  }, [setSelectedEntryId]);

  const handleBack = useCallback(() => {
    setSubView("vault");
    setSelectedEntryId(null);
  }, [setSelectedEntryId]);

  const handleToolsNavigate = useCallback((target: "generator" | "health" | "breach" | "dapps" | "badge" | "autotag" | "share" | "cloud" | "docs" | "mandate") => {
    setSubView(target);
  }, []);

  const closePalette = useCallback(() => setCmdPaletteOpen(false), []);


  if (settingsOpen) return (
    <div className="unlocked-wrap">
      <SettingsView />
      <CommandPalette isOpen={cmdPaletteOpen} onClose={closePalette} />
    </div>);


  if (documentsOpen) return (
    <div className="unlocked-wrap">
      <SecureDocumentsPanel />
      <CommandPalette isOpen={cmdPaletteOpen} onClose={closePalette} />
    </div>);



  if (addFormOpen) return <div className="unlocked-wrap"><div className="panel-full"><AddForm /></div></div>;
  if (editFormOpen && editEntryId) return <div className="unlocked-wrap"><div className="panel-full"><EditForm /></div></div>;
  if (identityFormOpen) return <div className="unlocked-wrap"><div className="panel-full"><IdentityForm /></div></div>;

  const renderContent = () => {
    if (activeTab === "vault") {
      if (subView === "detail" && selectedEntryId) {
        return (
          <div className="panel-full">
            <DetailPane onBack={handleBack} />
          </div>);

      }
      return <VaultPanel onSelectEntry={handleSelectEntry} />;
    }


    if (activeTab === "totp") {
      return <div className="panel-full"><TOTPPanel /></div>;
    }


    if (activeTab === "tools") {
      if (subView === "generator") return <div className="panel-full"><GeneratorPanel onClose={() => setSubView("tools")} /></div>;
      if (subView === "health") return <div className="panel-full"><PasswordHealthPanel onClose={() => setSubView("tools")} /></div>;
      if (subView === "breach") return <div className="panel-full"><BreachScannerPanel onClose={() => setSubView("tools")} /></div>;
      if (subView === "dapps") return <div className="panel-full"><DAppsPanel onClose={() => setSubView("tools")} /></div>;
      if (subView === "badge") return <div className="panel-full"><SecurityBadgePanel onClose={() => setSubView("tools")} /></div>;
      if (subView === "autotag") return <div className="panel-full"><AutoTagPanel onClose={() => setSubView("tools")} /></div>;
      if (subView === "share") return <div className="panel-full"><QuickSharePanel onBack={() => setSubView("tools")} /></div>;
      if (subView === "cloud") return <div className="panel-full"><CloudPanel /></div>;
      if (subView === "docs") return <div className="panel-full"><SecureDocumentsPanel onBack={() => setSubView("tools")} /></div>;
      if (subView === "mandate") return <div className="panel-full"><AgentMandatePanel onBack={() => setSubView("tools")} /></div>;
      return <ToolsPanel onNavigate={handleToolsNavigate} />;
    }


  };

  return (
    <div className="unlocked-wrap-v2">
      {}
      <header className="ext-header">
        <div className="ext-header-logo">
          <img
            src={typeof chrome !== "undefined" && chrome.runtime?.getURL ? chrome.runtime.getURL("icons/shield.svg") : "/icons/shield.svg"}
            alt="VaultKeepR" width={26} height={26} />
          
          <div style={{ display: "flex", flexDirection: "column", justifyContent: "center" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
              <span className="ext-header-name">VaultKeepR</span>
              {isDemoMode &&
              <button
                type="button"
                title="Demo mode active — click to exit"
                aria-label="Exit demo mode"
                onClick={() => setIsDemoMode(false)}
                style={{
                  fontSize: 8,
                  fontWeight: 700,
                  letterSpacing: "0.08em",
                  color: "#f59e0b",
                  background: "rgba(245,158,11,0.12)",
                  border: "1px solid rgba(245,158,11,0.35)",
                  borderRadius: 3,
                  padding: "1px 4px",
                  cursor: "pointer",
                  lineHeight: 1.4,
                  textTransform: "uppercase",
                  fontFamily: "monospace"
                }}>
                
                  DEMO
                </button>
              }
              {(isPremium || vaultIsPremium) && <button
                type="button"
                className="ext-header-btn"
                title="Premium"
                aria-label="Premium"
                style={{ padding: 2, marginLeft: -2 }}
                onClick={(e) => {
                  e.stopPropagation();
                  beginSettings();
                  setTimeout(() => window.dispatchEvent(new CustomEvent("open-premium")), 80);
                }}>
                
                <Crown size={12} color="var(--vk-accent)" strokeWidth={2.5} />
              </button>}
            </div>
            {address &&
            <div style={{ display: "flex", alignItems: "center", gap: 4, marginTop: 1 }}>
                <div style={{ width: 5, height: 5, borderRadius: "50%", backgroundColor: "#10b981", flexShrink: 0 }} />
                <span style={{ fontSize: 9, color: "var(--vk-text-muted)", fontFamily: "monospace", letterSpacing: "0.3px", opacity: 0.7 }}>
                  {address.slice(0, 6)}…{address.slice(-4)}
                </span>
              </div>
            }
          </div>
        </div>

        <div className="ext-header-actions">
          {}
          <button id="tour-btn-save" type="button" className="ext-header-btn" title={t("header.saveToIpfs")} onClick={openIpfsSave}>
            <Save size={16} strokeWidth={2} />
          </button>
          {}
          <button id="tour-btn-settings" type="button" className="ext-header-btn" title={t("header.settings")} onClick={beginSettings}>
            <Settings size={16} strokeWidth={2} />
          </button>
          {}
          <div id="tour-btn-add" ref={addMenuRef} className="ext-add-wrap">
            <button
              type="button"
              className="ext-header-btn ext-header-btn--accent"
              title={t("header.newEntry")}
              onClick={(e) => {e.stopPropagation();setAddMenuOpen((o) => !o);}}>
              
              <Plus size={16} strokeWidth={2.5} />
            </button>
            {addMenuOpen &&
            <div className="ext-add-menu">
                <button type="button" className="ext-add-item" onClick={() => {setAddMenuOpen(false);beginAddLogin("identifiants");setSelectedEntryId(null);}}>
                  <KeyRound size={16} strokeWidth={2} />
                  {t("header.newLogin")}
                </button>
                <button type="button" className="ext-add-item" onClick={() => {setAddMenuOpen(false);beginAddLogin("cartes");setSelectedEntryId(null);}}>
                  <CreditCard size={16} strokeWidth={2} />
                  {t("addForm.groupCartes")}
                </button>
                <button type="button" className="ext-add-item" onClick={() => {setAddMenuOpen(false);beginAddLogin("notes");setSelectedEntryId(null);}}>
                  <FileText size={16} strokeWidth={2} />
                  {t("addForm.groupNotes")}
                </button>
                <button type="button" className="ext-add-item" onClick={() => {setAddMenuOpen(false);beginAddLogin("seeds");setSelectedEntryId(null);}}>
                  <Wallet size={16} strokeWidth={2} />
                  {t("seed.cryptoSeedTitle")}
                </button>
                <button type="button" className="ext-add-item" onClick={() => {setAddMenuOpen(false);beginAddLogin("api");setSelectedEntryId(null);}}>
                  <KeyRound size={16} strokeWidth={2} />
                  {t("listScreen.apiKeys")}
                </button>
                <button type="button" className="ext-add-item" onClick={() => {setAddMenuOpen(false);beginAddIdentity(null);}}>
                  <User size={16} strokeWidth={2} />
                  {t("header.newIdentity")}
                </button>
              </div>
            }
          </div>
        </div>
      </header>

      {}
      {ipfsSaveOpen &&
      <div className="ext-ipfs-bar">
          <div className="ext-ipfs-header">
            <Save size={14} strokeWidth={2.5} style={{ color: "var(--vk-accent)" }} />
            <span className="ext-ipfs-title">{t("header.saveToIpfs")}</span>
            <button type="button" className="ext-ipfs-close" onClick={() => setIpfsSaveOpen(false)} aria-label={t("common.close")}>×</button>
          </div>
          <div className="ext-ipfs-body">
            <input
            ref={ipfsSaveInputRef} type="password" className="ext-ipfs-input"
            placeholder={extensionConnected ? t("header.saveToIpfsPlaceholderConnected") : t("header.saveToIpfsPlaceholder")}
            value={ipfsSavePassword} onChange={(e) => setIpfsSavePassword(e.target.value)}
            onKeyDown={(e) => {if (e.key === "Enter") doIpfsSave();}}
            disabled={ipfsSaving} autoComplete="current-password" />
          
            <button type="button" className="ext-ipfs-save-btn" onClick={() => doIpfsSave()} disabled={ipfsSaving}>
              {ipfsSaving ? t("header.saving") : t("common.save")}
            </button>
          </div>
        </div>
      }

      <SaveBanner />
      <SaveFeedback />
      <SyncConflictBanner />
      <PassageReadOnlyLine />

      {}
      <main className="ext-content">
        {renderContent()}
      </main>

      {}
      <div id="tour-tab-bar">
        <BottomTabBar active={activeTab} onChange={handleTabChange} isPremium={isPremium || vaultIsPremium} />
      </div>

      {}
      {generatorOverlayOpen &&
      <div className="generator-panel-overlay generator-panel-overlay--root" onClick={(e) => e.target === e.currentTarget && setGeneratorOverlayOpen(false)}>
          <GeneratorPanel onClose={() => setGeneratorOverlayOpen(false)} />
        </div>
      }

      <CommandPalette isOpen={cmdPaletteOpen} onClose={closePalette} />

      {createPortal(<WalletSignOverlay signOverlay={signOverlay} onClose={closeSignOverlay} />, document.body)}
    </div>);

}