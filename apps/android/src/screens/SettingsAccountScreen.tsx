import { getDeviceLimitForTier } from "@vaultkeepr/premium";
import React, { useState } from "react";
import { View, Text, ScrollView, TouchableOpacity, ActivityIndicator, StyleSheet, Alert } from "react-native";
import { useNavigation } from "@react-navigation/native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useVault } from "../context/VaultContext";
import { usePremium } from "../context/PremiumContext";
import { useLocale } from "../context/LocaleContext";
import { useWallet } from "../context/WalletContext";
import { C, R, shadows, useThemedStyles } from "../theme";
import { hapticLight, hapticSuccess } from "../lib/haptics";
import { IconChevronLeft, IconCrown, IconMail, IconShield } from "../components/Icons";
import { AliasPanel } from "../components/AliasPanel";
import { useVaultGuard } from "../hooks/useVaultGuard";

export default function SettingsAccountScreen() {
  const s = useThemedStyles(() => SettingsAccountStyles());
  const { t } = useLocale();
  const navigation = useNavigation();
  const { vault, setViewState } = useVault();
  const { isPremium, premiumUntil, devices, removeDevice, tier } = usePremium();
  const { address } = useWallet();
  const [revokingDeviceId, setRevokingDeviceId] = useState<string | null>(null);
  useVaultGuard();

  const goBack = () => navigation.goBack();

  const handleRevokeDevice = async (deviceId: string, label: string) => {
    Alert.alert(
      t("settings.revokeDeviceTitle"),
      `${label}\n\n${t("settings.revokeDeviceBody")}`,
      [
      { text: t("common.cancel"), style: "cancel" },
      {
        text: t("settings.revokeDevice"),
        style: "destructive",
        onPress: async () => {
          setRevokingDeviceId(deviceId);
          try {
            const res = await removeDevice(deviceId);
            if (!res.ok) Alert.alert(t("common.error"), res.error || t("common.error"));else
            hapticSuccess();
          } catch (e) {
            Alert.alert(t("common.error"), e instanceof Error ? e.message : String(e));
          } finally {
            setRevokingDeviceId(null);
          }
        }
      }]

    );
  };

  return (
    <SafeAreaView style={s.container} edges={["top", "left", "right"]}>
      <View style={s.header}>
        <TouchableOpacity onPress={goBack} style={s.backBtn}>
          <IconChevronLeft size={20} color={C.accent} />
          <Text style={s.backBtnText}>{t("common.back")}</Text>
        </TouchableOpacity>
        <Text style={s.headerTitle}>{t("settings.menuAccount")}</Text>
      </View>

      <ScrollView style={s.scroll} contentContainerStyle={s.content}>
        <View style={s.card}>
          <View style={s.sectionHeader}>
            <IconCrown size={18} color={C.accent} />
            <Text style={s.sectionTitle}>Premium</Text>
          </View>
          <TouchableOpacity
            style={s.row}
            onPress={() => setViewState("premium")}
            activeOpacity={0.7}>
            
            <Text style={[s.hint, { flex: 1 }]}>
              {isPremium ?
              <Text style={{ color: C.success }}>
                  {t("premium.activeUntil")} {premiumUntil ? new Date(premiumUntil).toLocaleDateString() : ""}
                </Text> :
              t("sync.subscribe")}
            </Text>
            <Text style={s.viewText}>{t("common.view")}</Text>
          </TouchableOpacity>

          {isPremium && devices.length > 0 &&
          <View style={{ marginTop: 12 }}>
              <View style={s.separator} />
              <Text style={s.deviceTitle}>
                {t("settings.connectedDevices").replace("{count}", String(devices.length)).replace("{max}", String(getDeviceLimitForTier(tier)))}
              </Text>
              {devices.map((dev) => {
              const isRevoking = revokingDeviceId === dev.deviceId;
              const label = dev.label || dev.platform || t("settings.device");
              return (
                <View key={dev.deviceId} style={[s.deviceRow, isRevoking && { opacity: 0.5 }]}>
                    <View style={{ flex: 1 }}>
                      <Text style={s.deviceName}>{label}</Text>
                      <Text style={s.deviceInfo}>
                        {t("settings.deviceLastSeen")} {new Date(dev.lastSeenAt).toLocaleDateString()}
                      </Text>
                    </View>
                    {isRevoking ?
                  <ActivityIndicator size="small" color={C.destructive} /> :

                  <TouchableOpacity onPress={() => handleRevokeDevice(dev.deviceId, label)} style={s.revokeBtn}>
                        <Text style={s.revokeText}>{t("settings.revokeDevice")}</Text>
                      </TouchableOpacity>
                  }
                  </View>);

            })}
            </View>
          }
        </View>

        {isPremium && address &&
        <View style={s.card}>
            <View style={s.sectionHeader}>
              <IconMail size={18} color={C.text} />
              <Text style={s.sectionTitle}>{t("alias.title")}</Text>
            </View>
            <AliasPanel t={t} />
          </View>
        }


      </ScrollView>
    </SafeAreaView>);

}

const SettingsAccountStyles = () => StyleSheet.create({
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
  row: { flexDirection: "row", alignItems: "center", paddingVertical: 8 },
  viewText: { color: C.accent, fontSize: 14, fontWeight: "600" },
  hint: { color: C.textMuted, fontSize: 14 },
  separator: { height: 1, backgroundColor: C.border, marginVertical: 12 },
  deviceTitle: { fontSize: 14, fontWeight: "600", color: C.text, marginBottom: 8 },
  deviceRow: { flexDirection: "row", alignItems: "center", paddingVertical: 10, gap: 12 },
  deviceName: { fontSize: 14, color: C.text, fontWeight: "600" },
  deviceInfo: { fontSize: 12, color: C.textMuted, marginTop: 2 },
  revokeBtn: { paddingVertical: 4, paddingHorizontal: 8, borderRadius: R.sm, backgroundColor: "rgba(239,68,68,0.1)" },
  revokeText: { color: C.destructive, fontSize: 12, fontWeight: "600" },
  button: {
    backgroundColor: C.surfaceHover,
    borderRadius: R.pill,
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: C.border,
    alignSelf: "flex-start",
    marginTop: 12
  },
  buttonText: { color: C.text, fontSize: 13, fontWeight: "600" }
});