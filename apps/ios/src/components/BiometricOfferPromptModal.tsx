import React, { useState, useEffect } from "react";
import { Modal, View, Text, StyleSheet, TouchableOpacity } from "react-native";
import { Fingerprint } from "lucide-react-native";
import { C, R, useThemedStyles } from "../theme";
import { useLocale } from "../context/LocaleContext";
import { useVault } from "../context/VaultContext";
import { clearPendingBiometricOffer, getPendingBiometricOfferKind, type BiometricOfferKind } from "../lib/postCreateBiometricOffer";
import { ButtonPrimary } from "./ButtonPrimary";

interface BiometricOfferPromptModalProps {
  visible: boolean;
  onDone: () => void;
}

export function BiometricOfferPromptModal({ visible, onDone }: BiometricOfferPromptModalProps) {
  const s = useThemedStyles(() => BiometricOfferStyles());
  const { t } = useLocale();
  const { masterPassword, setBiometricEnabled } = useVault();
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [kind, setKind] = useState<BiometricOfferKind>("create");

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    void getPendingBiometricOfferKind().then((pendingKind) => {
      if (!cancelled) setKind(pendingKind);
    });
    return () => { cancelled = true; };
  }, [visible]);

  const isImport = kind === "import";

  const handleLater = async () => {
    await clearPendingBiometricOffer();
    onDone();
  };

  const handleEnable = async () => {
    setWorking(true);
    setError("");
    try {
      await setBiometricEnabled(true, masterPassword);
      await clearPendingBiometricOffer();
      onDone();
    } catch {
      setError(t("biometricOffer.failed"));
    } finally {
      setWorking(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={() => { void handleLater(); }}>
      <View style={s.backdrop}>
        <View style={s.card}>
          <View style={s.iconWrap}>
            <Fingerprint size={30} color={C.accent} strokeWidth={1.8} />
          </View>
          <Text style={s.title}>
            {t(isImport ? "postImportReenroll.titleBiometric" : "biometricOffer.title")}
          </Text>
          <Text style={s.body}>
            {t(isImport ? "postImportReenroll.bodyBiometric" : "biometricOffer.body")}
          </Text>
          {error ? <Text style={s.errorText}>{error}</Text> : null}
          <ButtonPrimary
            label={working ? t("common.loading") : t(isImport ? "postImportReenroll.action" : "biometricOffer.enable")}
            onPress={() => { void handleEnable(); }}
            loading={working} />
          <TouchableOpacity
            style={s.laterBtn}
            onPress={() => { void handleLater(); }}
            disabled={working}
            activeOpacity={0.7}>
            <Text style={s.laterText}>{t("biometricOffer.later")}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const BiometricOfferStyles = () => StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.75)",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24
  },
  card: {
    width: "100%",
    maxWidth: 380,
    backgroundColor: C.surface,
    borderRadius: R.lg,
    borderWidth: 1,
    borderColor: C.border,
    padding: 22
  },
  iconWrap: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: C.bg,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "center",
    marginBottom: 14
  },
  title: {
    fontSize: 17,
    fontWeight: "700",
    color: C.text,
    textAlign: "center",
    marginBottom: 8
  },
  body: {
    fontSize: 13,
    lineHeight: 19,
    color: C.textMuted,
    textAlign: "center",
    marginBottom: 18
  },
  errorText: {
    fontSize: 12,
    color: "#E36A64",
    marginBottom: 12,
    textAlign: "center"
  },
  laterBtn: {
    marginTop: 12,
    paddingVertical: 10,
    alignItems: "center"
  },
  laterText: {
    fontSize: 13,
    color: C.textMuted
  }
});
