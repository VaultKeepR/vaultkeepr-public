import React, { useState } from "react";
import { Modal, View, Text, StyleSheet, TouchableOpacity } from "react-native";
import { ShieldCheck, FileDown, Check } from "lucide-react-native";
import { C, R, useThemedStyles } from "../theme";
import { useLocale } from "../context/LocaleContext";
import { ButtonPrimary } from "./ButtonPrimary";
import { clearPendingBackupNudge } from "../lib/encryptedBackup";
import { hapticSuccess } from "../lib/haptics";
import { useVault } from "../context/VaultContext";
import { BackupPasswordRequiredError } from "../lib/backupExport";
import { BackupPasswordSetupModal } from "./BackupPasswordSetupModal";

interface BackupPromptModalProps {
  visible: boolean;
  onDone: () => void;
}

export function BackupPromptModal({ visible, onDone }: BackupPromptModalProps) {
  const s = useThemedStyles(BackupPromptStyles);
  const { t } = useLocale();
  const { exportBackupFile, setBackupPassword } = useVault();
  const [needBackupPassword, setNeedBackupPassword] = useState(false);
  const [exported, setExported] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");

  const handleExport = async () => {
    setWorking(true);
    setError("");
    try {
      await exportBackupFile(t("common.backupTitle"));
      setExported(true);
      hapticSuccess();
    } catch (e) {
      // A vault without a backup password cannot produce a file a new device could open.
      if (e instanceof BackupPasswordRequiredError) {
        setNeedBackupPassword(true);
        setError(t("backupPassword.requiredToExport"));
      } else {
        setError((e as Error).message);
      }
    } finally {
      setWorking(false);
    }
  };

  const handleBackupPassword = async (password: string) => {
    await setBackupPassword(password);
    setNeedBackupPassword(false);
    setError("");
    setWorking(true);
    try {
      await exportBackupFile(t("common.backupTitle"));
      setExported(true);
      hapticSuccess();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setWorking(false);
    }
  };

  const handleContinue = async () => {
    await clearPendingBackupNudge();
    onDone();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={() => {}}>
      <View style={s.backdrop}>
        <View style={s.card}>
          <View style={s.iconWrap}>
            <ShieldCheck size={30} color={C.accent} strokeWidth={1.8} />
          </View>
          <Text style={s.title}>{t("backupPrompt.title")}</Text>
          <Text style={s.body}>{t("backupPrompt.body")}</Text>

          <TouchableOpacity
            style={[s.exportBtn, exported && s.exportBtnDone]}
            onPress={handleExport}
            disabled={working}
            activeOpacity={0.7}>
            <FileDown size={16} color={exported ? "#34d399" : C.accent} />
            <Text style={[s.exportText, exported && { color: "#34d399" }]}>
              {exported ? t("backupPrompt.exportDone") : t("backupPrompt.export")}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[s.checkRow, !exported && { opacity: 0.4 }]}
            onPress={() => { if (exported) setConfirmed((v) => !v); }}
            disabled={!exported}
            activeOpacity={0.7}>
            <View style={[s.checkbox, confirmed && s.checkboxOn]}>
              {confirmed && <Check size={13} color="#fff" strokeWidth={2.4} />}
            </View>
            <Text style={s.confirmText}>{t("backupPrompt.confirm")}</Text>
          </TouchableOpacity>

          {error ? <Text style={s.errorText}>{error}</Text> : null}

          <ButtonPrimary
            label={t("backupPrompt.continue")}
            onPress={handleContinue}
            disabled={!confirmed || working} />

          <BackupPasswordSetupModal
            visible={needBackupPassword}
            onCancel={() => setNeedBackupPassword(false)}
            onSubmit={handleBackupPassword} />
        </View>
      </View>
    </Modal>
  );
}

const BackupPromptStyles = () => StyleSheet.create({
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
  exportBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 12,
    borderRadius: R.md,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.bg,
    marginBottom: 12
  },
  exportBtnDone: {
    borderColor: "rgba(52,211,153,0.3)",
    backgroundColor: "rgba(52,211,153,0.08)"
  },
  exportText: {
    fontSize: 14,
    fontWeight: "600",
    color: C.accent
  },
  checkRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 16
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: C.border,
    alignItems: "center",
    justifyContent: "center"
  },
  checkboxOn: {
    backgroundColor: C.accent,
    borderColor: C.accent
  },
  confirmText: {
    flex: 1,
    fontSize: 13,
    color: C.text
  },
  errorText: {
    fontSize: 12,
    color: "#E36A64",
    marginBottom: 12,
    textAlign: "center"
  }
});