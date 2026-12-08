import { logger } from "@vaultkeepr/logger";
import React, { useState, useEffect } from "react";
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, Linking, Platform } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Constants from "expo-constants";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useNavigation, type NavigationProp } from "@react-navigation/native";
import { useLocale } from "../context/LocaleContext";
import { useVault } from "../context/VaultContext";
import { useNfc } from "../context/NfcContext";
import { C, R, shadows, useThemedStyles } from "../theme";
import {
  IconLock,
  IconCloud,
  IconChevronLeft,
  IconSettings,
  IconShield,
  IconUser,
  IconGlobe,
  IconKey,
  IconCrown } from
"../components/Icons";
import { Nfc, Fingerprint, QrCode } from "lucide-react-native";

import { Passkey } from "react-native-passkey";
import { type RootStackParamList } from "../navigation/RootNavigator";
import { Alert } from "react-native";

type SettingsScreenProps = {embedded?: boolean;};

export default function SettingsScreen({ embedded }: SettingsScreenProps) {
  const s = useThemedStyles(() => SettingsStyles());
  const { t, locale, setLocale } = useLocale();
  const navigation = useNavigation<NavigationProp<RootStackParamList>>();
  const { vault, lock, saveVault, biometricEnabled, masterPassword } = useVault();
  const { isSupported: nfcSupported } = useNfc();
  const isUnlocked = vault !== null;

  const [hasPasskey, setHasPasskey] = useState(false);
  const [benchRunning, setBenchRunning] = useState(false);

  /**
   * Dev-only post-quantum benchmark: long-press the version line in a
   * development build. Never reachable in a release build (`__DEV__` is false)
   * and never called by product code.
   */
  const runPqBench = async () => {
    if (benchRunning) return;
    setBenchRunning(true);
    try {
      const { runPqHybridBench } = await import("@vaultkeepr/core");
      const r = await runPqHybridBench({ iterations: 5 });
      // Device benchmark numbers, dev builds only: one greppable line that
      // shows up in Xcode, Metro and `adb logcat`. Nothing here touches the
      // screenshot protection; the alert below stays the in-app view.
      if (__DEV__) {
        console.log(
          "[pq-bench] " +
          `platform=${Platform.OS} it=${r.iterations} ` +
          `keygen=${r.keygenMs.toFixed(1)}ms ` +
          `encaps=${r.encapsulateMs.toFixed(1)}ms ` +
          `decaps=${r.decapsulateMs.toFixed(1)}ms ` +
          `envelope-create=${r.envelopeCreateMs.toFixed(1)}ms ` +
          `envelope-open=${r.envelopeOpenMs.toFixed(1)}ms ` +
          `unlock=${r.unlockMs.toFixed(1)}ms ` +
          `bytes=${r.envelopeBytes} b64=${r.envelopeBase64Chars}`
        );
      }
      Alert.alert(
        "PQ bench (dev)",
        [
        `iterations: ${r.iterations}`,
        `ML-KEM keygen: ${r.keygenMs.toFixed(1)} ms`,
        `encapsulate: ${r.encapsulateMs.toFixed(1)} ms`,
        `decapsulate: ${r.decapsulateMs.toFixed(1)} ms`,
        `hybrid envelope create: ${r.envelopeCreateMs.toFixed(1)} ms`,
        `hybrid envelope open: ${r.envelopeOpenMs.toFixed(1)} ms`,
        `unlock (derive + open): ${r.unlockMs.toFixed(1)} ms`,
        `envelope: ${r.envelopeBytes} B / ${r.envelopeBase64Chars} b64 chars`
        ].join("\n")
      );
    } catch (e: any) {
      Alert.alert("PQ bench (dev)", e?.message || "failed");
    } finally {
      setBenchRunning(false);
    }
  };

  useEffect(() => {

    Promise.all([
    AsyncStorage.getItem("vk-has-passkey"),
    AsyncStorage.getItem("vaultKeeperBiometricPref")]
    ).then(([passkey, bioPref]) => {

      const unlockedViaBio = isUnlocked && !masterPassword;
      if (passkey === "true" || bioPref === "1" || unlockedViaBio) setHasPasskey(true);
    });
  }, [isUnlocked, masterPassword]);

  const handleLock = async () => {
    await saveVault();
    lock();
  };

  const renderMenuRow = (
  IconComponent: any,
  title: string,
  screen: keyof RootStackParamList,
  iconColor: string,
  iconBg: string) =>

  <TouchableOpacity
    style={s.menuRow}
    onPress={() => navigation.navigate(screen as any)}
    activeOpacity={0.7}>
    
      <View style={s.menuRowLeft}>
        <View style={[s.menuRowIconBox, { backgroundColor: iconBg }]}>
          <IconComponent size={18} color={iconColor} />
        </View>
        <Text style={s.menuRowTitle}>{title}</Text>
      </View>
      <IconChevronLeft
      size={20}
      color={C.border}
      style={{ transform: [{ rotate: "180deg" }] }} />
    
    </TouchableOpacity>;


  const Container = embedded ? View : SafeAreaView;

  return (
    <Container style={s.container}>
      {!embedded &&
      <View style={s.header}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={s.backBtn}>
            <IconChevronLeft size={20} color={C.accent} />
            <Text style={s.backBtnText}>{t("common.back")}</Text>
          </TouchableOpacity>
          <Text style={s.headerTitle}>{t("settings.title")}</Text>
        </View>
      }
      <View style={s.menuHeaderContainer}>
        <Text style={s.menuHeaderTitle}>{t("settings.title")}</Text>
      </View>
      <ScrollView style={s.scroll} contentContainerStyle={s.scrollContentMenu}>
        {isUnlocked ?
        <>
            {!hasPasskey && !biometricEnabled &&
          <TouchableOpacity
            style={[s.menuGroup, { marginBottom: 24, padding: 16, backgroundColor: 'rgba(227,106,100,0.05)', borderColor: 'rgba(227,106,100,0.3)', borderWidth: 1 }]}
            onPress={async () => {
              logger.debug("[UI] Clic sur Go Passwordless");
              try {
                const supported = Passkey.isSupported();
                if (!supported) {
                  Alert.alert(t("common.error"), t("unlock.passkeyNotSupported"));
                  return;
                }


                let storedDeviceId = await AsyncStorage.getItem("vk-device-id");
                if (!storedDeviceId) {

                  const raw = Array.from({ length: 8 }, () =>
                  Math.floor(Math.random() * 256).toString(16).padStart(2, '0')
                  ).join('');
                  storedDeviceId = "vk-" + raw;
                  await AsyncStorage.setItem("vk-device-id", storedDeviceId);
                }

                const userId = btoa(storedDeviceId).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
                const challenge = "dGVzdC1jaGFsbGVuZ2UtZm9yLXBvYw";

                const result = await Passkey.create({
                  challenge,
                  pubKeyCredParams: [
                  { alg: -7, type: "public-key" },
                  { alg: -257, type: "public-key" }],

                  rp: {
                    id: "app.vaultkeepr.xyz",
                    name: "VaultKeepR"
                  },
                  user: {
                    id: userId,
                    name: storedDeviceId,
                    displayName: "VaultKeepR"
                  },
                  authenticatorSelection: {
                    residentKey: "preferred",
                    userVerification: "preferred"
                  }
                });

                logger.debug("[Passkey] Créé avec succès :", result);
                await AsyncStorage.setItem("vk-has-passkey", "true");
                setHasPasskey(true);
                Alert.alert(t("common.success"), `Passkey ID: ${result.id.substring(0, 15)}...`);
              } catch (err: any) {
                logger.error("[Passkey Error]", err);
                Alert.alert(t("common.error"), err?.message || String(err));
              }
            }}
            activeOpacity={0.8}>
            
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
                <View style={{ backgroundColor: 'rgba(227,106,100,0.12)', padding: 12, borderRadius: 12 }}>
                  <Fingerprint size={28} color={C.accent} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 16, fontWeight: 'bold', color: C.accent, marginBottom: 4 }}>{t("settings.goPasswordlessTitle")}</Text>
                  <Text style={{ fontSize: 13, color: C.textMuted, lineHeight: 18 }}>{t("settings.goPasswordlessDesc")}</Text>
                </View>
              </View>
            </TouchableOpacity>
          }

            <View style={s.menuGroup}>
            {renderMenuRow(
              IconSettings,
              t("locked.tabGeneral"),
              "SettingsAdvanced",
              C.accent,
              C.accentSoft
            )}
            {renderMenuRow(
              IconUser,
              t("locked.tabAccount"),
              "SettingsAccount",
              C.accent,
              C.accentSoft
            )}
            {renderMenuRow(
              IconShield,
              t("locked.security"),
              "SettingsAccess",
              C.accent,
              C.accentSoft
            )}
            {renderMenuRow(
              IconShield,
              t("settings.privacy"),
              "SettingsPrivacy",
              C.accent,
              C.accentSoft
            )}
            {renderMenuRow(
              IconShield,
              t("legacy.title"),
              "Legacy",
              C.accent,
              C.accentSoft
            )}
            {renderMenuRow(
              IconCloud,
              t("locked.tabSync"),
              "SettingsSync",
              C.accent,
              C.accentSoft
            )}
            {renderMenuRow(
              QrCode,
              t("sync.scannerConnectedDevices"),
              "SyncScanner" as any,
              C.accent,
              C.accentSoft
            )}
            {renderMenuRow(
              IconKey,
              t("agentMandate.title"),
              "AgentMandate" as any,
              C.accent,
              C.accentSoft
            )}
          </View>

          {}
          <TouchableOpacity
            style={[s.menuGroup, { marginTop: 16, flexDirection: "row", alignItems: "center", padding: 16, gap: 14 }]}
            onPress={() => navigation.navigate("Premium" as any)}
            activeOpacity={0.7}>
            
            <View style={[s.menuRowIconBox, { backgroundColor: C.accentSoft }]}>
              <IconCrown size={20} color={C.accent} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[s.menuRowTitle, { fontSize: 15, fontWeight: "700" }]}>{t("premium.title")}</Text>
              <Text style={{ fontSize: 12, color: C.textMuted, marginTop: 2 }}>{t("premium.badgeSub")}</Text>
            </View>
            <IconChevronLeft size={20} color={C.border} style={{ transform: [{ rotate: "180deg" }] }} />
          </TouchableOpacity>
          </> :

        <View style={s.lockedHint}>
            <IconLock size={28} color={C.textMuted} />
            <Text style={s.lockedHintTitle}>{t("settings.lockedTitle")}</Text>
            <Text style={s.lockedHintBody}>{t("settings.lockedBody")}</Text>
            
            <View style={s.separator} />
            
            <View style={s.sectionHeader}>
              <IconGlobe size={18} color={C.textMuted} />
              <Text style={s.sectionTitle}>{t("settings.tabGeneral")}</Text>
            </View>
            <View style={s.chipRow}>
              {["en", "fr"].map((l) =>
            <TouchableOpacity
              key={l}
              style={[s.chip, locale === l && s.chipActive]}
              onPress={() => setLocale(l as any)}>
              
                  <Text style={[s.chipText, locale === l && s.chipTextActive]}>
                    {t(l === "en" ? "settingsPage.langEn" : "settingsPage.langFr")}
                  </Text>
                </TouchableOpacity>
            )}
            </View>
          </View>
        }

        <View style={s.aboutSection}>
          <Text style={s.aboutTitle}>VaultKeepR</Text>
          <Text
            style={s.aboutVersion}
            suppressHighlighting
            onLongPress={__DEV__ ? runPqBench : undefined}>
            
            Version {Constants.expoConfig?.version ?? "1.8.1"}
            {benchRunning ? " (bench…)" : ""}
          </Text>
          <TouchableOpacity
            onPress={() => Linking.openURL("https://vaultkeepr.xyz")}
            activeOpacity={0.7}
            style={s.aboutLink}>
            
            <Text style={s.aboutLinkText}>vaultkeepr.xyz</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => Linking.openURL("https://vaultkeepr.xyz/changelog")}
            activeOpacity={0.7}
            style={{ marginTop: 4 }}>
            
            <Text style={[s.aboutLinkText, { fontSize: 13 }]}>{t("landing.footerChangelog")}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => Linking.openURL("mailto:support@vaultkeepr.xyz")}
            activeOpacity={0.7}
            style={{ marginTop: 4 }}>
            
            <Text style={[s.aboutLinkText, { fontSize: 13 }]}>{t("settings.contactSupport")}</Text>
          </TouchableOpacity>
        </View>

        {isUnlocked &&
        <TouchableOpacity
          style={s.lockBtn}
          onPress={handleLock}
          activeOpacity={0.7}>
          
            <IconLock size={16} color="#ef4444" />
            <Text style={s.lockBtnText}>{t("settings.lockVault")}</Text>
          </TouchableOpacity>
        }
      </ScrollView>
    </Container>);

}

const SettingsStyles = () => StyleSheet.create({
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
  menuHeaderContainer: { paddingHorizontal: 20, paddingVertical: 24 },
  menuHeaderTitle: { fontSize: 28, fontWeight: "800", color: C.text, letterSpacing: -0.5 },
  scroll: { flex: 1 },
  scrollContentMenu: { paddingHorizontal: 16, paddingBottom: 40 },
  menuGroup: {
    backgroundColor: C.surface,
    borderRadius: R.lg,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: C.border,
    ...shadows.card
  },
  menuRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: C.border
  },
  menuRowLeft: { flexDirection: "row", alignItems: "center", gap: 14 },
  menuRowIconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center"
  },
  menuRowTitle: { fontSize: 16, fontWeight: "600", color: C.text, letterSpacing: -0.2 },
  aboutSection: { marginTop: 40, alignItems: "center", gap: 4 },
  aboutTitle: { fontSize: 18, fontWeight: "800", color: C.text, letterSpacing: 1 },
  aboutVersion: { fontSize: 13, color: C.textMuted },
  aboutLink: { marginTop: 8 },
  aboutLinkText: { color: C.accent, fontSize: 14, fontWeight: "600" },
  lockedHint: {
    alignItems: "center",
    justifyContent: "center",
    padding: 32,
    gap: 12,
    marginVertical: 8,
    backgroundColor: C.surface,
    borderRadius: R.lg,
    borderWidth: 1,
    borderColor: C.border
  },
  lockedHintTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: C.text,
    textAlign: "center"
  },
  lockedHintBody: {
    fontSize: 13,
    color: C.textMuted,
    textAlign: "center",
    lineHeight: 20
  },
  lockBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 32,
    paddingVertical: 12,
    marginHorizontal: 16,
    backgroundColor: "rgba(239, 68, 68, 0.1)",
    borderRadius: R.md,
    borderWidth: 1,
    borderColor: "rgba(239, 68, 68, 0.2)"
  },
  lockBtnText: {
    fontSize: 15,
    fontWeight: "600",
    color: "#ef4444"
  },
  separator: { height: 1, backgroundColor: C.border, marginVertical: 16, width: "100%" },
  sectionHeader: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 12 },
  sectionTitle: { fontSize: 15, fontWeight: "600", color: C.textMuted, letterSpacing: -0.2 },
  chipRow: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 8, marginTop: 4 },
  chip: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: R.pill,
    backgroundColor: C.surfaceHover,
    borderWidth: 1,
    borderColor: C.border
  },
  chipActive: { backgroundColor: C.accent, borderColor: C.accent },
  chipText: { fontSize: 14, color: C.textMuted, fontWeight: "500" },
  chipTextActive: { color: "#fff", fontWeight: "600" }
});