import React, { useEffect, useState, useRef } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Switch,
  ActivityIndicator,
  StyleSheet,
  Alert,
  TextInput,
  KeyboardAvoidingView,
  Platform
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Keychain from "react-native-keychain";
import { KeyRound } from "lucide-react-native";
import { useVault } from "../context/VaultContext";
import { useLocale } from "../context/LocaleContext";
import { C, R, shadows, useThemedStyles } from "../theme";
import { hapticLight } from "../lib/haptics";
import { IconChevronLeft, IconLock } from "../components/Icons";
import {
  SESSION_TTL_OPTIONS,
  getSessionTtlValue,
  setSessionTtlValue
} from "../lib/sessionTtl";
import { MIN_BACKUP_PASSWORD_LENGTH } from "@vaultkeepr/core";
import { useVaultGuard } from "../hooks/useVaultGuard";
import { useSecureScreen } from "../hooks/useSecureScreen";

const CLIPBOARD_CLEAR_KEY = "vaultkeeper_clipboard_clear";

export default function SettingsAccessScreen() {
  const s = useThemedStyles(() => SettingsAccessStyles());
  const { t, locale, setLocale } = useLocale();
  useSecureScreen();
  const navigation = useNavigation();
  const {
    vault,
    masterPassword,
    biometricEnabled,
    setBiometricEnabled,
    setBackupPassword,
    getBackupPasswordStatus,
    removeBackupPassword
  } = useVault();
  useVaultGuard();

  const [biometryType, setBiometryType] = useState<string | null>(null);
  const [biometricLoading, setBiometricLoading] = useState(false);
  const [sessionTtlVal, setSessionTtlVal] = useState("1440");
  const [clipboardClearEnabled, setClipboardClearEnabled] = useState(true);

  const [hasBackupPassword, setHasBackupPassword] = useState(false);
  const [backupPwdOpen, setBackupPwdOpen] = useState(false);
  const [backupPwd, setBackupPwd] = useState("");
  const [backupPwdConfirm, setBackupPwdConfirm] = useState("");
  const [backupBusy, setBackupBusy] = useState(false);

  const scrollViewRef = useRef<ScrollView>(null);
  const backupPwdConfirmRef = useRef<TextInput>(null);

  useEffect(() => {
    Keychain.getSupportedBiometryType().then((type) =>
      setBiometryType(type ?? null)
    );
    getSessionTtlValue().then(setSessionTtlVal);
    getBackupPasswordStatus().then(setHasBackupPassword);
    AsyncStorage.getItem(CLIPBOARD_CLEAR_KEY).then((v) => {
      if (v === "false") setClipboardClearEnabled(false);
    });
  }, []);

  const handleToggleClipboardClear = async (val: boolean) => {
    setClipboardClearEnabled(val);
    await AsyncStorage.setItem(CLIPBOARD_CLEAR_KEY, String(val));
  };

  const handleSaveBackupPassword = async () => {
    if (backupBusy || backupPwd.length < MIN_BACKUP_PASSWORD_LENGTH || backupPwd !== backupPwdConfirm) return;
    setBackupBusy(true);
    try {
      await setBackupPassword(backupPwd);
      setHasBackupPassword(true);
      setBackupPwdOpen(false);
      setBackupPwd("");
      setBackupPwdConfirm("");
      Alert.alert(t("common.success"), t("backupPassword.setSuccess"));
    } catch (e) {
      Alert.alert(t("common.error"), e instanceof Error ? e.message : String(e));
    } finally {
      setBackupBusy(false);
    }
  };

  const handleToggleBiometric = async (enabled: boolean) => {
    if (enabled) {
      const PROBE_SERVICE = "vaultKeeperBiometricProbe";
      setBiometricLoading(true);
      try {
        await Keychain.setGenericPassword("probe", "1", {
          service: PROBE_SERVICE,
          accessible: Keychain.ACCESSIBLE.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
          accessControl: Keychain.ACCESS_CONTROL.BIOMETRY_CURRENT_SET
        });

        const probeResult = await Keychain.getGenericPassword({
          service: PROBE_SERVICE,
          authenticationPrompt: {
            title: t("unlock.biometricUnlock"),
            cancel: t("common.cancel")
          }
        });

        await Keychain.resetGenericPassword({ service: PROBE_SERVICE }).catch(() => {});

        if (!probeResult) {
          setBiometricLoading(false);
          return;
        }

        if (masterPassword) {
          await setBiometricEnabled(true, masterPassword);
        } else {
          setBiometricLoading(false);
          Alert.prompt(
            t("common.masterPassword"),
            t("vault.syncPasswordDescription") || "Enter your password to complete activation.",
            async (pwd) => {
              if (!pwd?.trim()) return;
              setBiometricLoading(true);
              try {
                await setBiometricEnabled(true, pwd.trim());
              } catch (e) {
                Alert.alert(t("common.error"), e instanceof Error ? e.message : String(e));
              } finally {
                setBiometricLoading(false);
              }
            },
            "secure-text"
          );
          return;
        }
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        if (!msg.includes("cancel") && !msg.includes("Cancel") && !msg.includes("annul")) {
          Alert.alert(t("common.error"), msg);
        }
        setBiometricLoading(false);
        return;
      }
    } else {
      setBiometricLoading(true);
      try {
        await setBiometricEnabled(false);
      } catch (e) {
        Alert.alert(t("common.error"), e instanceof Error ? e.message : String(e));
      }
    }
    setBiometricLoading(false);
  };

  const goBack = () => navigation.goBack();

  return (
    <SafeAreaView style={s.container} edges={["top", "left", "right"]}>
      <View style={s.header}>
        <TouchableOpacity onPress={goBack} style={s.backBtn}>
          <IconChevronLeft size={20} color={C.accent} />
          <Text style={s.backBtnText}>{t("common.back")}</Text>
        </TouchableOpacity>
        <Text style={s.headerTitle}>{t("settings.menuAccess")}</Text>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          ref={scrollViewRef}
          style={s.scroll}
          contentContainerStyle={[s.content, { paddingBottom: 100 }]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          showsVerticalScrollIndicator={false}
          automaticallyAdjustKeyboardInsets={Platform.OS === "ios"}
        >
          <View style={s.card}>
            <View style={s.sectionHeader}>
              <IconLock size={18} color={C.text} />
              <Text style={s.sectionTitle}>{t("sync.security")}</Text>
            </View>

            {biometryType && (
              <>
                <View style={s.switchRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={s.switchLabel}>{t("sync.passkeyUnlock")}</Text>
                    <Text style={[s.hint, { fontSize: 12 }]}>
                      {t("unlock.biometricHint")}
                    </Text>
                  </View>
                  {biometricLoading ? (
                    <ActivityIndicator color={C.accent} />
                  ) : (
                    <Switch
                      value={biometricEnabled}
                      onValueChange={handleToggleBiometric}
                      trackColor={{ false: C.border, true: C.accent }}
                      thumbColor={C.text}
                    />
                  )}
                </View>
                <View style={s.separator} />
              </>
            )}

            <Text style={s.hint}>{t("settings.sessionDuration")}</Text>
            <View style={s.chipRow}>
              {SESSION_TTL_OPTIONS.map((o) => (
                <TouchableOpacity
                  key={o.value}
                  style={[s.chip, sessionTtlVal === o.value && s.chipActive]}
                  onPress={async () => {
                    hapticLight();
                    setSessionTtlVal(o.value);
                    await setSessionTtlValue(o.value);
                  }}
                >
                  <Text
                    style={[
                      s.chipText,
                      sessionTtlVal === o.value && s.chipTextActive
                    ]}
                  >
                    {t(`settings.${o.labelKey}` as any)}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={s.separator} />

            <View style={s.switchRow}>
              <View style={{ flex: 1 }}>
                <Text style={s.switchLabel}>{t("settings.clipboardAutoClear")}</Text>
                <Text style={[s.hint, { fontSize: 12 }]}>
                  {t("settings.clipboardAutoClearHint")}
                </Text>
              </View>
              <Switch
                value={clipboardClearEnabled}
                onValueChange={handleToggleClipboardClear}
                trackColor={{ false: C.border, true: C.accent }}
                thumbColor={C.text}
              />
            </View>
          </View>

          <View style={s.card}>
            <View style={s.sectionHeader}>
              <KeyRound size={18} color="#fbbf24" />
              <Text style={s.sectionTitle}>{t("backupPassword.title")}</Text>
              <View
                style={[
                  s.badge,
                  hasBackupPassword ? s.badgeGreen : s.badgeYellow
                ]}
              >
                <Text
                  style={[
                    s.badgeText,
                    hasBackupPassword ? s.badgeTextGreen : s.badgeTextYellow
                  ]}
                >
                  {hasBackupPassword
                    ? t("locked.on")
                    : t("backupPassword.recommended")}
                </Text>
              </View>
            </View>
            <Text style={s.hint}>{t("backupPassword.description")}</Text>

            {biometricEnabled && !hasBackupPassword && (
              <View style={s.warningRow}>
                <Text style={s.warningText}>{t("backupPassword.warning")}</Text>
              </View>
            )}

            {!backupPwdOpen ? (
              <TouchableOpacity
                style={s.linkBtn}
                onPress={() => {
                  setBackupPwdOpen(true);
                  setBackupPwd("");
                  setBackupPwdConfirm("");
                  setTimeout(() => {
                    scrollViewRef.current?.scrollToEnd({ animated: true });
                  }, 150);
                }}
              >
                <Text style={s.linkBtnText}>
                  {hasBackupPassword
                    ? t("backupPassword.change")
                    : t("backupPassword.set")}
                </Text>
              </TouchableOpacity>
            ) : (
              <View style={s.formCol}>
                <TextInput
                  style={s.formInput}
                  placeholder={t("common.masterPassword")}
                  placeholderTextColor={C.textMuted}
                  value={backupPwd}
                  onChangeText={setBackupPwd}
                  secureTextEntry
                  autoCapitalize="none"
                  autoCorrect={false}
                  editable={!backupBusy}
                  returnKeyType="next"
                  onSubmitEditing={() => backupPwdConfirmRef.current?.focus()}
                  onFocus={() => {
                    setTimeout(() => {
                      scrollViewRef.current?.scrollToEnd({ animated: true });
                    }, 150);
                  }}
                />

                <TextInput
                  ref={backupPwdConfirmRef}
                  style={s.formInput}
                  placeholder={t("common.confirmPassword")}
                  placeholderTextColor={C.textMuted}
                  value={backupPwdConfirm}
                  onChangeText={setBackupPwdConfirm}
                  secureTextEntry
                  autoCapitalize="none"
                  autoCorrect={false}
                  editable={!backupBusy}
                  returnKeyType="done"
                  onSubmitEditing={handleSaveBackupPassword}
                  onFocus={() => {
                    setTimeout(() => {
                      scrollViewRef.current?.scrollToEnd({ animated: true });
                    }, 150);
                  }}
                />

                <View style={s.formRow}>
                  <TouchableOpacity
                    style={[
                      s.btnPrimary,
                      (backupBusy ||
                        backupPwd.length < MIN_BACKUP_PASSWORD_LENGTH ||
                        backupPwd !== backupPwdConfirm) &&
                        s.btnDisabled
                    ]}
                    disabled={
                      backupBusy ||
                      backupPwd.length < MIN_BACKUP_PASSWORD_LENGTH ||
                      backupPwd !== backupPwdConfirm
                    }
                    onPress={handleSaveBackupPassword}
                  >
                    {backupBusy ? (
                      <ActivityIndicator color="#fff" size="small" />
                    ) : (
                      <Text style={s.btnPrimaryText}>{t("common.save")}</Text>
                    )}
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={s.btnSecondary}
                    onPress={() => {
                      setBackupPwdOpen(false);
                      setBackupPwd("");
                      setBackupPwdConfirm("");
                    }}
                    disabled={backupBusy}
                  >
                    <Text style={s.btnSecondaryText}>{t("common.cancel")}</Text>
                  </TouchableOpacity>
                </View>
                {hasBackupPassword && (
                  <TouchableOpacity
                    style={s.removeBtn}
                    disabled={backupBusy}
                    onPress={async () => {
                      Alert.alert(
                        t("backupPassword.title"),
                        t("backupPassword.remove"),
                        [
                          { text: t("common.cancel"), style: "cancel" },
                          {
                            text: t("common.delete"),
                            style: "destructive",
                            onPress: async () => {
                              try {
                                await removeBackupPassword();
                                setHasBackupPassword(false);
                                setBackupPwdOpen(false);
                                Alert.alert(
                                  t("common.success"),
                                  t("backupPassword.removed")
                                );
                              } catch (e) {
                                Alert.alert(
                                  t("common.error"),
                                  e instanceof Error
                                    ? e.message
                                    : String(e)
                                );
                              }
                            }
                          }
                        ]
                      );
                    }}
                  >
                    <Text style={s.removeBtnText}>
                      {t("backupPassword.remove")}
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const SettingsAccessStyles = () =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: C.bg },
    header: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 16,
      paddingVertical: 12,
      borderBottomWidth: 1,
      borderBottomColor: C.border,
      backgroundColor: C.surface,
      ...shadows.header
    },
    backBtn: { flexDirection: "row", alignItems: "center", gap: 4, width: 80 },
    backBtnText: { color: C.accent, fontSize: 16, fontWeight: "500" },
    headerTitle: {
      flex: 1,
      fontSize: 17,
      fontWeight: "600",
      color: C.text,
      textAlign: "center",
      marginRight: 80
    },
    scroll: { flex: 1 },
    content: { padding: 16, gap: 16 },
    card: {
      backgroundColor: C.surface,
      borderRadius: R.lg,
      padding: 16,
      borderWidth: 1,
      borderColor: C.border,
      ...shadows.card
    },
    sectionHeader: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      marginBottom: 12
    },
    sectionTitle: {
      fontSize: 16,
      fontWeight: "700",
      color: C.text,
      letterSpacing: -0.2
    },
    chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 },
    chip: {
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: R.pill,
      backgroundColor: C.surfaceHover,
      borderWidth: 1,
      borderColor: C.border
    },
    chipActive: { backgroundColor: C.accent, borderColor: C.accent },
    chipText: { fontSize: 13, color: C.textMuted, fontWeight: "500" },
    chipTextActive: { color: "#fff", fontWeight: "600" },
    hint: { color: C.textMuted, fontSize: 14, marginBottom: 4 },
    separator: { height: 1, backgroundColor: C.border, marginVertical: 12 },
    switchRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 12
    },
    switchLabel: { fontSize: 14, color: C.text, fontWeight: "500" },
    badge: {
      marginLeft: "auto",
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: R.pill,
      borderWidth: 1
    },
    badgeGreen: {
      backgroundColor: "rgba(16,185,129,0.12)",
      borderColor: "rgba(16,185,129,0.3)"
    },
    badgeYellow: {
      backgroundColor: "rgba(251,191,36,0.12)",
      borderColor: "rgba(251,191,36,0.3)"
    },
    badgeText: { fontSize: 11, fontWeight: "700" },
    badgeTextGreen: { color: "#10b981" },
    badgeTextYellow: { color: "#fbbf24" },
    warningRow: {
      backgroundColor: "rgba(251,191,36,0.08)",
      borderRadius: R.md,
      borderWidth: 1,
      borderColor: "rgba(251,191,36,0.2)",
      padding: 12,
      marginVertical: 8
    },
    warningText: { fontSize: 12, color: "#fbbf24", lineHeight: 17 },
    linkBtn: { paddingVertical: 12, marginTop: 4 },
    linkBtnText: { color: C.accent, fontSize: 14, fontWeight: "600" },
    formCol: { gap: 10, marginTop: 8 },
    formInput: {
      backgroundColor: C.bg,
      borderWidth: 1,
      borderColor: C.border,
      borderRadius: R.md,
      paddingHorizontal: 14,
      paddingVertical: 12,
      fontSize: 15,
      color: C.text
    },
    formRow: { flexDirection: "row", gap: 8 },
    btnPrimary: {
      flex: 1,
      backgroundColor: C.accent,
      borderRadius: R.md,
      paddingVertical: 12,
      alignItems: "center"
    },
    btnDisabled: { opacity: 0.5 },
    btnPrimaryText: { color: "#fff", fontSize: 14, fontWeight: "700" },
    btnSecondary: {
      paddingVertical: 12,
      paddingHorizontal: 16,
      borderRadius: R.md,
      borderWidth: 1,
      borderColor: C.border,
      alignItems: "center"
    },
    btnSecondaryText: { color: C.textMuted, fontSize: 14, fontWeight: "600" },
    removeBtn: { paddingVertical: 8, marginTop: 4, alignSelf: "flex-start" },
    removeBtnText: {
      color: C.textMuted,
      fontSize: 12,
      fontWeight: "500",
      textDecorationLine: "underline"
    }
  });
