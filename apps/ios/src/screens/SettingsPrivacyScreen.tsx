import React, { useEffect, useState } from "react";
import { View, Text, ScrollView, TouchableOpacity, Switch, StyleSheet, Platform } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useLocale } from "../context/LocaleContext";
import { C, R, shadows, useThemedStyles } from "../theme";
import { hapticLight } from "../lib/haptics";
import { IconChevronLeft, IconShield } from "../components/Icons";
import {
  getSyncFrequency,
  setSyncFrequency,
  SYNC_FREQUENCIES,
  type SyncFrequency } from
"../storage/syncStorage";
import { isBiometricAutofillRequired, setBiometricAutofillRequired } from "../storage/autofillStorage";
import { setBreachAlertsEnabled, areBreachAlertsEnabled } from "../lib/breachAlerts";
import { registerBackgroundBreachTask, unregisterBackgroundBreachTask } from "../lib/breachBackgroundTask";
import { useVaultGuard } from "../hooks/useVaultGuard";
import { useSecureScreen } from "../hooks/useSecureScreen";

const CLIPBOARD_CLEAR_KEY = "vaultkeeper_clipboard_clear";

export default function SettingsPrivacyScreen() {
  const s = useThemedStyles(() => SettingsPrivacyStyles());
  const { t } = useLocale();
  useSecureScreen();
  const navigation = useNavigation();
  useVaultGuard();

  const [syncFreq, setSyncFreq] = useState<SyncFrequency>("5");
  const [clipboardClearEnabled, setClipboardClearEnabled] = useState(true);
  const [breachAlertsOn, setBreachAlertsOn] = useState(false);
    const [requireBio, setRequireBio] = useState(true);

  useEffect(() => {
    getSyncFrequency().then((f) => {if (f) setSyncFreq(f);});
    AsyncStorage.getItem(CLIPBOARD_CLEAR_KEY).then((v) => {
      if (v === "false") setClipboardClearEnabled(false);
    });
    isBiometricAutofillRequired().then((r) => setRequireBio(r));
    areBreachAlertsEnabled().then((on) => {
      setBreachAlertsOn(on);
      if (on) registerBackgroundBreachTask().catch(() => {});
    });
  }, []);

  const syncFreqLabel = (f: SyncFrequency): string => {
    switch (f) {
      case "off":return t("settings.syncFrequencyOff");
      case "manual":return t("settings.syncFrequencyManual");
      case "1":return t("settings.syncFrequency1m");
      case "15":return t("settings.syncFrequency15m");
      default:return t("settings.syncFrequency5m");
    }
  };

  const goBack = () => navigation.goBack();

  return (
    <SafeAreaView style={s.container} edges={["top", "left", "right"]}>
      <View style={s.header}>
        <TouchableOpacity onPress={goBack} style={s.backBtn}>
          <IconChevronLeft size={20} color={C.accent} />
          <Text style={s.backBtnText}>{t("common.back")}</Text>
        </TouchableOpacity>
        <Text style={s.headerTitle}>{t("settings.privacy")}</Text>
      </View>

      <ScrollView style={s.scroll} contentContainerStyle={s.content}>
        {}
        <View style={s.card}>
          <View style={s.sectionHeader}>
            <IconShield size={18} color={C.text} />
            <Text style={s.sectionTitle}>{t("settings.syncFrequency")}</Text>
          </View>
          <Text style={s.hint}>{t("settings.syncFrequencyDesc")}</Text>
          <View style={s.chipRow}>
            {SYNC_FREQUENCIES.map((f) =>
            <TouchableOpacity
              key={f}
              style={[s.chip, syncFreq === f && s.chipActive]}
              onPress={() => {hapticLight();setSyncFreq(f);setSyncFrequency(f);}}
              activeOpacity={0.7}>
              
                <Text style={[s.chipText, syncFreq === f && s.chipTextActive]}>
                  {syncFreqLabel(f)}
                </Text>
              </TouchableOpacity>
            )}
          </View>
        </View>

        {}
        <View style={s.card}>
          <View style={s.sectionHeader}>
            <IconShield size={18} color={C.text} />
            <Text style={s.sectionTitle}>{t("settings.clipboardAutoClear")}</Text>
          </View>
          <Text style={s.hint}>{t("settings.clipboardAutoClearHint")}</Text>
          <View style={s.switchRow}>
            <Switch
              value={clipboardClearEnabled}
              onValueChange={async (v) => {
                setClipboardClearEnabled(v);
                await AsyncStorage.setItem(CLIPBOARD_CLEAR_KEY, String(v));
                hapticLight();
              }}
              trackColor={{ false: C.border, true: C.accent }}
              thumbColor={C.text} />
            
          </View>
        </View>

        {}
        <View style={s.card}>
          <View style={s.sectionHeader}>
            <IconShield size={18} color={C.text} />
            <Text style={s.sectionTitle}>{t("settings.breachAlerts")}</Text>
          </View>
          <Text style={s.hint}>{t("settings.breachAlertsHint")}</Text>
          <View style={s.switchRow}>
            <Switch
              value={breachAlertsOn}
              onValueChange={async (v) => {
                hapticLight();
                const ok = await setBreachAlertsEnabled(v, t("breachAlert.channelName"));
                setBreachAlertsOn(ok ? v : false);
                if (ok && v) await registerBackgroundBreachTask();
                if (ok && !v) await unregisterBackgroundBreachTask();
              }}
              trackColor={{ false: C.border, true: C.accent }}
              thumbColor={C.text} />

          </View>
        </View>

        {}
        {Platform.OS === "ios" &&
        <View style={s.card}>
            <View style={s.sectionHeader}>
              <IconShield size={18} color={C.text} />
              <Text style={s.sectionTitle}>{t("settings.requireBiometricAutofill")}</Text>
            </View>
            <Text style={s.hint}>{t("settings.requireBiometricAutofillDesc")}</Text>
            <View style={s.switchRow}>
              <Switch
              value={requireBio}
              onValueChange={(v) => {
                setRequireBio(v);
                setBiometricAutofillRequired(v);
                hapticLight();
              }}
              trackColor={{ false: C.border, true: C.accent }}
              thumbColor={C.text} />
            
            </View>
          </View>
        }
      </ScrollView>
    </SafeAreaView>);

}

const SettingsPrivacyStyles = () => StyleSheet.create({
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
  headerTitle: { flex: 1, fontSize: 17, fontWeight: "600", color: C.text, textAlign: "center", marginRight: 80 },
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
  sectionHeader: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 12 },
  sectionTitle: { fontSize: 16, fontWeight: "700", color: C.text, letterSpacing: -0.2 },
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
  hint: { color: C.textMuted, fontSize: 14, marginBottom: 8 },
  switchRow: { flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 12, marginTop: 8 }
});