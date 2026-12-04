import { useRef, useState, useEffect, useCallback } from "react";
import { toast } from "sonner";
import { useVault } from "../context/VaultContext";
import { useLocale } from "../context/LocaleContext";
import { sendMessage } from "../lib/chromeMessaging";

export interface SignOverlayState {
  visible: boolean;
  address: string | null;
  qrUri: string | null;
}





export function useIpfsSave() {
  const { saveToIpfs } = useVault();
  const { t } = useLocale();
  const [ipfsSaveOpen, setIpfsSaveOpen] = useState(false);
  const [ipfsSavePassword, setIpfsSavePassword] = useState("");
  const [ipfsSaving, setIpfsSaving] = useState(false);
  const [extensionConnected, setExtensionConnected] = useState(false);
  const ipfsSaveInputRef = useRef<HTMLInputElement>(null);


  const [signOverlay, setSignOverlay] = useState<SignOverlayState>({ visible: false, address: null, qrUri: null });

  const closeSignOverlay = useCallback(() => {
    setSignOverlay({ visible: false, address: null, qrUri: null });
  }, []);


  useEffect(() => {
    if (typeof chrome === "undefined" || !chrome?.runtime?.onMessage) return;
    const handler = (msg: {type?: string;error?: string;address?: string;qrUri?: string;}) => {
      if (msg?.type === "UPLOAD_NEEDS_WALLET_SIGN") {
        setSignOverlay({
          visible: true,
          address: msg.address || null,
          qrUri: msg.qrUri || null
        });
      } else if (msg?.type === "UPLOAD_SIGN_FAILED") {
        setSignOverlay({ visible: false, address: null, qrUri: null });
        toast.error(msg.error || t("header.signFailed"), { duration: 8000 });
      } else if (msg?.type === "UPLOAD_SIGN_OK") {
        setSignOverlay({ visible: false, address: null, qrUri: null });
      }
    };
    chrome.runtime.onMessage.addListener(handler);
    return () => chrome.runtime.onMessage.removeListener(handler);
  }, [t]);

  const openIpfsSave = async () => {
    setIpfsSaveOpen(true);
    setIpfsSavePassword("");
    const { connected } = await sendMessage<{connected: boolean;}>({
      type: "GET_EXTENSION_CONNECTED"
    }).catch(() => ({ connected: false }));
    setExtensionConnected(!!connected);
    setTimeout(() => ipfsSaveInputRef.current?.focus(), 50);
  };

  const doIpfsSave = async (forceOverwrite = false) => {
    const { connected } = await sendMessage<{connected: boolean;}>({
      type: "GET_EXTENSION_CONNECTED"
    }).catch(() => ({ connected: false }));
    const pwd = (ipfsSaveInputRef.current?.value ?? ipfsSavePassword).trim();
    if (!pwd && !connected) {
      toast.error(t("header.enterPassword"));
      return;
    }
    setIpfsSaving(true);
    const toastId = toast.loading(t("header.saving"));
    const res = await saveToIpfs(pwd, { forceOverwrite });
    setIpfsSaving(false);
    toast.dismiss(toastId);
    if (res?.ok) {
      toast.success(t("header.savedOnIpfs") + " " + (res.cid ?? "—"));
      setIpfsSaveOpen(false);
    } else {
      if (res?.remoteNewer) {
        toast.error(res?.error || t("header.uploadFailed"), {
          duration: 10000,
          action: {
            label: t("vaultContext.remoteNewerForce"),
            onClick: () => doIpfsSave(true)
          }
        });
      } else {
        toast.error(res?.error || t("header.uploadFailed"));
      }
    }
  };

  return {
    ipfsSaveOpen,
    setIpfsSaveOpen,
    ipfsSavePassword,
    setIpfsSavePassword,
    ipfsSaving,
    extensionConnected,
    ipfsSaveInputRef,
    openIpfsSave,
    doIpfsSave,
    signOverlay,
    closeSignOverlay
  };
}