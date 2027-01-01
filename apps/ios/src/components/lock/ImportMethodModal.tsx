import React, { useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Modal,
  KeyboardAvoidingView,
  Platform } from
"react-native";
import { Fingerprint, ScanFace, KeyRound, X, Download } from "lucide-react-native";
import { C, R, Glass, shadows, useThemedStyles } from "../../theme";
import { PasswordStrengthBar } from "../PasswordStrengthBar";
import { ButtonPrimary } from "../ButtonPrimary";

interface ImportMethodModalProps {
  visible: boolean;
  entryCount: number;
  notice?: string | null;
  biometryType: string | null;
  loading: boolean;
  onBiometric: () => void;
  onPassword: (password: string) => void;
  onCancel: () => void;
  t: (key: string) => string;
}

export function ImportMethodModal({
  visible,
  entryCount,
  notice,
  biometryType,
  loading,
  onBiometric,
  onPassword,
  onCancel,
  t
}: ImportMethodModalProps) {
  const s = useThemedStyles(() => ImportMethodModalStyles());
  const [showPasswordForm, setShowPasswordForm] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handlePasswordSubmit = () => {
    if (!password.trim()) {setError(t("unlock.enterPassword"));return;}
    if (password !== confirmPassword) {setError(t("unlock.passwordsMismatch"));return;}
    if (password.length < 8) {setError(t("unlock.minPasswordLength"));return;}
    setError(null);
    onPassword(password);
  };

  const handleClose = () => {
    setShowPasswordForm(false);
    setPassword("");
    setConfirmPassword("");
    setError(null);
    onCancel();
  };

  const isFace = biometryType === "FaceID" || biometryType === "Face" || biometryType === "Iris";

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={handleClose}>
      <KeyboardAvoidingView
        style={s.overlay}
        behavior={Platform.OS === "ios" ? "padding" : undefined}>
        
        <View style={s.modal}>
          {}
          <View style={s.header}>
            <View style={s.iconWrap}>
              <Download size={28} color={C.accent} strokeWidth={1.8} />
            </View>
            <TouchableOpacity style={s.closeBtn} onPress={handleClose}>
              <X size={20} color={C.textMuted} />
            </TouchableOpacity>
          </View>

          {}
          <View style={s.content}>
            <Text style={s.title}>
              {t("postImportReenroll.titleBiometric")}
            </Text>
            <Text style={s.body}>
              {t("common.importModalTitle").replace("{count}", String(entryCount))}
            </Text>
            {notice ? <Text style={[s.body, { color: C.accent, fontWeight: "600" }]}>{notice}</Text> : null}
            <Text style={s.body}>{t("postImportReenroll.bodyBiometric")}</Text>

            {error ? <Text style={s.errorText}>{error}</Text> : null}

            {!showPasswordForm ?
            <View style={s.actions}>
                {}
                {biometryType &&
              <TouchableOpacity
                style={s.btnBiometric}
                onPress={onBiometric}
                disabled={loading}
                activeOpacity={0.8}>
                
                    {isFace ?
                <ScanFace size={20} color="#fff" strokeWidth={1.6} style={{ marginRight: 10 }} /> :

                <Fingerprint size={20} color="#fff" strokeWidth={1.6} style={{ marginRight: 10 }} />
                }
                    <Text style={s.btnBiometricText}>
                      {loading ? t("common.loading") : t("postImportReenroll.action")}
                    </Text>
                  </TouchableOpacity>
              }

                {}
                <TouchableOpacity
                style={s.btnPassword}
                onPress={() => setShowPasswordForm(true)}
                disabled={loading}
                activeOpacity={0.8}>
                
                  <KeyRound size={20} color={C.accent} strokeWidth={1.6} style={{ marginRight: 10 }} />
                  <Text style={s.btnPasswordText}>{t("common.importModalPassword")}</Text>
                </TouchableOpacity>
              </View> :

            <View style={s.actions}>
                <TextInput
                style={s.input}
                placeholder={t("common.masterPassword")}
                placeholderTextColor={C.textMuted}
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
                editable={!loading}
                returnKeyType="next" />
              
                <PasswordStrengthBar
                password={password}
                labels={{
                  label: t("locked.passwordStrengthLabel"),
                  weak: t("locked.passwordStrengthWeak"),
                  medium: t("locked.passwordStrengthMedium"),
                  strong: t("locked.passwordStrengthStrong")
                }} />
              
                <TextInput
                style={s.input}
                placeholder={t("common.confirmPassword")}
                placeholderTextColor={C.textMuted}
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
                editable={!loading}
                returnKeyType="done"
                onSubmitEditing={handlePasswordSubmit} />
              
                <ButtonPrimary
                label={t("unlock.createVault")}
                onPress={handlePasswordSubmit}
                loading={loading}
                style={{ marginTop: 4 }} />
              
                <TouchableOpacity
                style={s.btnBack}
                onPress={() => {setShowPasswordForm(false);setError(null);}}>
                
                  <Text style={s.btnBackText}>{t("common.back")}</Text>
                </TouchableOpacity>
              </View>
            }
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>);

}

const ImportMethodModalStyles = () => StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "center",
    alignItems: "center",
    padding: 24
  },
  modal: {
    width: "100%",
    maxWidth: 400,
    backgroundColor: C.surface,
    borderRadius: 28,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)"
  },
  header: {
    paddingTop: 28,
    paddingBottom: 16,
    alignItems: "center",
    position: "relative"
  },
  iconWrap: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: "rgba(167,139,250,0.12)",
    alignItems: "center",
    justifyContent: "center"
  },
  closeBtn: {
    position: "absolute",
    top: 20,
    right: 20,
    padding: 8
  },
  content: {
    paddingHorizontal: 24,
    paddingBottom: 28,
    alignItems: "center"
  },
  title: {
    fontSize: 20,
    fontWeight: "700",
    color: C.text,
    textAlign: "center",
    marginBottom: 8
  },
  body: {
    fontSize: 14,
    lineHeight: 20,
    color: C.textMuted,
    textAlign: "center",
    marginBottom: 24
  },
  errorText: {
    color: C.destructive,
    fontSize: 13,
    fontWeight: "600",
    textAlign: "center",
    backgroundColor: `${C.destructive}12`,
    padding: 10,
    borderRadius: R.md,
    borderWidth: 1,
    borderColor: `${C.destructive}22`,
    marginBottom: 12,
    alignSelf: "stretch"
  },
  actions: {
    width: "100%",
    gap: 12
  },
  btnBiometric: {
    height: 54,
    borderRadius: 16,
    backgroundColor: C.accent,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    ...shadows.primaryBtn
  },
  btnBiometricText: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "600"
  },
  btnPassword: {
    height: 54,
    borderRadius: 16,
    backgroundColor: "rgba(255,255,255,0.03)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center"
  },
  btnPasswordText: {
    color: C.accent,
    fontSize: 15,
    fontWeight: "600"
  },
  input: {
    backgroundColor: "rgba(255,255,255,0.04)",
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: R.md,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
    color: C.text
  },
  btnBack: {
    height: 44,
    alignItems: "center",
    justifyContent: "center"
  },
  btnBackText: {
    color: C.textMuted,
    fontSize: 14,
    fontWeight: "500"
  }
});