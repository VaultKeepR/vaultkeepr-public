import { useState, useEffect, useCallback } from "react";
import { Shield } from "lucide-react";
import { useChromeSession } from "./hooks/useChromeSession";
import { useClipboardClearToast } from "./hooks/useClipboardClearToast";
import { useCurrentTabUrl } from "./hooks/useCurrentTabUrl";
import { VaultProvider } from "./context/VaultContext";
import { useLocale } from "./context/LocaleContext";
import { DemoProvider } from "./context/DemoContext";
import { LockedView } from "./components/LockedView";
import { UnlockedLayout } from "./components/UnlockedLayout";
import {
  PostSyncPrfPrompt,
  shouldShowPostSyncPrfPrompt,
  clearPostSyncPending,
  getPostSyncPrfPromptKind,
  type PostSyncPrfPromptKind
} from "./components/PostSyncPrfPrompt";
import { Toaster } from "sonner";
import { ThemeProvider, useTheme } from "./context/ThemeContext";

export function App() {
  const { entries, locked, setEntries, setLocked, loading, hasLocalBackup } = useChromeSession();
  const { t } = useLocale();
  const currentTabUrl = useCurrentTabUrl();
  useClipboardClearToast();
  const [showPrfPrompt, setShowPrfPrompt] = useState(false);
  const [prfPromptKind, setPrfPromptKind] = useState<PostSyncPrfPromptKind>("create");

  useEffect(() => {
    if (locked || loading) return;
    let cancelled = false;
    const refresh = () => {
      void (async () => {
        const show = await shouldShowPostSyncPrfPrompt();
        const kind = show ? await getPostSyncPrfPromptKind() : "create";
        if (cancelled) return;
        setPrfPromptKind(kind);
        setShowPrfPrompt(show);
      })();
    };
    refresh();
    window.addEventListener("vk-passkey-offer-pending", refresh);
    return () => {
      cancelled = true;
      window.removeEventListener("vk-passkey-offer-pending", refresh);
    };
  }, [locked, loading]);

  const handlePrfPromptClose = useCallback(() => {
    setShowPrfPrompt(false);
    clearPostSyncPending();
  }, []);

  if (loading) {
    return (
      <div className="unlocked-wrap app-boot" role="status" aria-live="polite" aria-busy="true">
        <div className="app-boot-inner">
          <Shield className="app-boot-logo-icon" size={48} strokeWidth={1.35} aria-hidden />
          <div className="app-boot-dots" aria-hidden>
            <span />
            <span />
            <span />
          </div>
          <p className="app-boot-label">{t("common.loading")}</p>
        </div>
      </div>);
  }

  if (locked) {
    return (
      <>
        <LockedView
          setLocked={setLocked}
          setEntries={setEntries}
          hasLocalBackup={hasLocalBackup} />
        <ThemedToaster />
      </>);
  }

  return (
    <ThemeProvider>
    <VaultProvider
        entries={entries}
        setEntries={setEntries}
        locked={locked}
        setLocked={setLocked}
        currentTabUrl={currentTabUrl}>

          <DemoProvider>
            <UnlockedLayout />
            <PostSyncPrfPrompt open={showPrfPrompt} kind={prfPromptKind} onClose={handlePrfPromptClose} />
            <ThemedToaster />
          </DemoProvider>
    </VaultProvider>
    </ThemeProvider>);

}


function ThemedToaster() {
  const { resolvedTheme } = useTheme();
  return <Toaster position="bottom-center" theme={resolvedTheme} richColors />;
}
