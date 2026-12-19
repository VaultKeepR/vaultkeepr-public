import React, { useState } from "react";
import { Modal, View, Text, TextInput, StyleSheet, TouchableOpacity } from "react-native";
import { ShieldCheck } from "lucide-react-native";
import { MIN_BACKUP_PASSWORD_LENGTH } from "@vaultkeepr/core";
import { C, R, useThemedStyles } from "../theme";
import { useLocale } from "../context/LocaleContext";
import { ButtonPrimary } from "./ButtonPrimary";

export interface BackupPasswordSetupModalProps {
  visible: boolean;
  /** Called with the trimmed password. Throw to show a message and keep the dialog open. */
  onSubmit: (password: string) => Promise<void> | void;
  /** Called when the user backs out. Without a backup password the caller must not go on. */
  onCancel?: () => void;
  cancelLabel?: string;
}

/**
 * Asks for a backup password and its confirmation. Shared by vault creation, the backup prompt and
 * settings, so the 12 character rule and the "keep the file and the password" explanation are the
 * same everywhere.
 */
export function BackupPasswordSetupModal({
  visible,
  onSubmit,
  onCancel,
  cancelLabel
}: BackupPasswordSetupModalProps) {
  const s = useThemedStyles(BackupPasswordSetupStyles);
  const { t } = useLocale();
  const [pwd, setPwd] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [working, setWorking] = useState(false);

  const reset = () => {
    setPwd("");
    setConfirm("");
    setError("");
    setWorking(false);
  };

  const handleCancel = () => {
    reset();
    onCancel?.();
  };

  const handleSubmit = async () => {
    const value = pwd.trim();
    if (value.length < MIN_BACKUP_PASSWORD_LENGTH) {
      setError(t("backupPassword.tooShort").replace("{count}", String(MIN_BACKUP_PASSWORD_LENGTH)));
      return;
    }
    if (value !== confirm.trim()) {
      setError(t("backupPassword.mismatch"));
      return;
    }
    setWorking(true);
    setError("");
    try {
      await onSubmit(value);
      reset();
    } catch (e) {
      setError((e as Error)?.message || String(e));
      setWorking(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={handleCancel}>
      <View style={s.backdrop}>
        <View style={s.card}>
          <View style={s.iconWrap}>
            <ShieldCheck size={30} color={C.accent} strokeWidth={1.8} />
          </View>
          <Text style={s.title}>{t("backupPassword.setupTitle")}</Text>
          <Text style={s.body}>{t("backupPassword.setupBody")}</Text>

          <TextInput
            style={s.input}
            value={pwd}
            onChangeText={(v) => {
              setPwd(v);
              setError("");
            }}
            placeholder={t("backupPassword.field")}
            placeholderTextColor={C.textMuted}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            editable={!working}
          />
          <TextInput
            style={s.input}
            value={confirm}
            onChangeText={(v) => {
              setConfirm(v);
              setError("");
            }}
            placeholder={t("backupPassword.confirmField")}
            placeholderTextColor={C.textMuted}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            editable={!working}
          />

          {error ? <Text style={s.errorText}>{error}</Text> : null}

          <ButtonPrimary
            label={t("backupPassword.save")}
            onPress={handleSubmit}
            disabled={working || !pwd.trim() || !confirm.trim()}
          />

          {onCancel ? (
            <TouchableOpacity style={s.cancelBtn} onPress={handleCancel} disabled={working} activeOpacity={0.7}>
              <Text style={s.cancelText}>{cancelLabel ?? t("common.cancel")}</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

const BackupPasswordSetupStyles = () => StyleSheet.create({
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
    marginBottom: 16
  },
  input: {
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.bg,
    borderRadius: R.md,
    paddingHorizontal: 12,
    paddingVertical: 11,
    color: C.text,
    fontSize: 14,
    marginBottom: 10
  },
  errorText: {
    fontSize: 12,
    color: "#E36A64",
    marginBottom: 12,
    textAlign: "center"
  },
  cancelBtn: {
    alignSelf: "center",
    paddingVertical: 10,
    marginTop: 6
  },
  cancelText: {
    fontSize: 13,
    color: C.textMuted
  }
});
