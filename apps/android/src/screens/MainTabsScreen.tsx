import React, { useEffect, useState, useRef } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Pressable,
  Animated } from
"react-native";
import {
  SafeAreaView,
  useSafeAreaInsets } from
"react-native-safe-area-context";
import { useVault } from "../context/VaultContext";
import { useWallet } from "../context/WalletContext";
import { APP_NAME } from "../lib/branding";

import {
  LogoShield,
  IconLock,
  IconSettings,
  IconClock,
  IconZap,
  IconSearch,
  IconCrown,
  IconShare,
  IconChevronLeft } from
"../components/Icons";
import { useLocale } from "../context/LocaleContext";
import { usePremium } from "../context/PremiumContext";
import { C, R, shadows, useThemedStyles } from "../theme";
import ListScreen from "./ListScreen";
import TOTPScreen from "./TOTPScreen";
import SettingsScreen from "./SettingsScreen";
import CloudScreen from "./CloudScreen";
import { useAutoLock } from "../hooks/useAutoLock";
import { useDeviceSecurity } from "../hooks/useDeviceSecurity";
import { useNavigation, type NavigationProp } from "@react-navigation/native";
import type { RootStackParamList } from "../navigation/RootNavigator";
import { QuickSearchModal } from "../components/QuickSearchModal";
import { BackupPromptModal } from "../components/BackupPromptModal";
import { BiometricOfferPromptModal } from "../components/BiometricOfferPromptModal";
import * as Keychain from "react-native-keychain";
import { hasPendingBiometricOffer, clearPendingBiometricOffer } from "../lib/postCreateBiometricOffer";
import { PassageScreen, PassageReadOnlyLine } from "../components/PassageScreen";
import { hasPendingBackupNudge } from "../lib/encryptedBackup";
import { maybeRunScheduledBreachCheck } from "../lib/breachAlerts";
import { SyncStatusBar } from "../components/SyncStatusBar";
import SecurityScreen from "./SecurityScreen";

type TabId = "list" | "totp" | "security";

function TabBarItem({
  icon: Icon,
  label,
  active,
  onPress,
  badge






}: {icon: React.ComponentType<{size?: number;color?: string;}>;label: string;active: boolean;onPress: () => void;badge?: boolean;}) {
  const s = useThemedStyles(() => MainTabsStyles());
  return (
    <Pressable style={s.tabBarItem} onPress={onPress}>
      {({ pressed }: {pressed: boolean;}) =>
      <View style={[s.tabBarItemInner, pressed && s.tabBarItemPressed]}>
          <View style={s.tabBarIconWrap}>
            <Icon size={20} color={active ? C.accent : C.textMuted} />
            {active && <View style={s.tabBarDot} />}
          </View>
          <Text
          style={[s.tabBarLabel, active && s.tabBarLabelActive]}
          numberOfLines={1}>
          
            {label}
          </Text>
        </View>
      }
    </Pressable>);

}

export default function MainTabsScreen() {
  const s = useThemedStyles(() => MainTabsStyles());
  const { viewState, setViewState, saveVault, lock, vault, passageOffer, passageReadOnly, createPassageKey, dismissPassageOffer, biometricEnabled } = useVault();
  const { t } = useLocale();
  const { isPremium } = usePremium();
  const { address } = useWallet();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NavigationProp<RootStackParamList>>();

  const { protectScreen, unprotectScreen, isCompromised } = useDeviceSecurity();
  useEffect(() => {
    protectScreen();
    return () => {
      unprotectScreen();
    };
  }, []);

  useEffect(() => {
    if (vault === null) {
      navigation.reset({ index: 0, routes: [{ name: "Unlock" }] });
    }
  }, [vault, navigation]);

  const tab: TabId =
  viewState === "totp" ?
  "totp" :
  viewState === "security" ||
  viewState === "password-health" ||
  viewState === "breach-scanner" ||
  viewState === "generator" ||
  viewState === "cloud" ?
  "security" :
  "list";


  const [activeTab, setActiveTab] = useState<TabId>("list");


  useEffect(() => {
    if (viewState === "totp") setActiveTab("totp");else
    if (
    viewState === "security" ||
    viewState === "password-health" ||
    viewState === "breach-scanner" ||
    viewState === "generator" ||
    viewState === "cloud")

    setActiveTab("security");else
    if (viewState === "list" || viewState === "settings")
    setActiveTab("list");
  }, [viewState]);


  const fadeAnim = useRef(new Animated.Value(1)).current;
  const slideAnim = useRef(new Animated.Value(0)).current;

  const switchTab = (newTab: TabId) => {

    if (newTab === activeTab && viewState !== "settings" && viewState !== "cloud") return;


    Animated.parallel([
    Animated.timing(fadeAnim, {
      toValue: 0,
      duration: 100,
      useNativeDriver: true
    }),
    Animated.timing(slideAnim, {
      toValue: -8,
      duration: 100,
      useNativeDriver: true
    })]
    ).start(() => {
      setActiveTab(newTab);
      if (newTab === "list") setViewState("list");else
      if (newTab === "totp") setViewState("totp");else
      if (newTab === "security") setViewState("security");

      slideAnim.setValue(8);
      Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 180,
        useNativeDriver: true
      }),
      Animated.spring(slideAnim, {
        toValue: 0,
        useNativeDriver: true,
        tension: 80,
        friction: 12
      })]
      ).start();
    });
  };


  useAutoLock();

  const [quickSearchVisible, setQuickSearchVisible] = useState(false);
  const [backupPromptVisible, setBackupPromptVisible] = useState(false);
  const [backupPromptChecked, setBackupPromptChecked] = useState(false);
  const [biometricOfferVisible, setBiometricOfferVisible] = useState(false);
  useEffect(() => {
    hasPendingBackupNudge()
      .then(setBackupPromptVisible)
      .catch(() => {})
      .finally(() => setBackupPromptChecked(true));
  }, []);

  useEffect(() => {
    if (!backupPromptChecked || backupPromptVisible) return;
    if (biometricEnabled) {
      void clearPendingBiometricOffer();
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const [pending, type] = await Promise.all([
          hasPendingBiometricOffer(),
          Keychain.getSupportedBiometryType()
        ]);
        if (!cancelled && pending && type) setBiometricOfferVisible(true);
      } catch {}
    })();
    return () => {
      cancelled = true;
    };
  }, [backupPromptChecked, backupPromptVisible, biometricEnabled, vault]);

  useEffect(() => {
    const entries = vault?.entries ?? [];
    if (!entries.length) return;
    maybeRunScheduledBreachCheck(entries, {
      titleOne: t("breachAlert.titleOne"),
      titleMany: t("breachAlert.titleMany"),
      bodyOne: t("breachAlert.bodyOne"),
      bodyMany: t("breachAlert.bodyMany"),
      channelName: t("breachAlert.channelName")
    }).catch(() => {});
  }, [vault, t]);

  const fabRef = useRef<View>(null);


  return (
    <View style={s.container}>
      {passageReadOnly ? <PassageReadOnlyLine /> : null}
      {passageOffer ? (
        <PassageScreen onCreate={createPassageKey} onLater={dismissPassageOffer} onDone={dismissPassageOffer} />
      ) : null}
      <SafeAreaView style={s.safeTop} edges={["top", "left", "right"]}>
        {}
        <View style={s.header}>
            {activeTab === "totp" ||
          activeTab === "security" ||
          viewState === "settings" ?
          <View
            style={{ flexDirection: "row", alignItems: "center", flex: 1 }}>
            
                <TouchableOpacity
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 4,
                minHeight: 32
              }}
              onPress={() => {
                if (viewState === "settings") {
                  setViewState("list");
                } else if (viewState === "cloud") {
                  setViewState("security");
                } else {
                  switchTab("list");
                }
              }}
              activeOpacity={0.7}>
              
                  <IconChevronLeft size={20} color={C.accent} />
                  <Text
                style={{ color: C.accent, fontSize: 16, fontWeight: "600" }}>
                
                    {t("common.back")}
                  </Text>
                </TouchableOpacity>
                <Text
              style={{
                flex: 1,
                fontSize: 17,
                fontWeight: "600",
                color: C.text,
                textAlign: "center",
                marginRight: 70
              }}>
              
                  {activeTab === "totp" ?
              t("tabs.totp") :
              viewState === "cloud" ?
              t("cloud.title") :
              activeTab === "security" ?
              t("tabs.tools") :
              viewState === "settings" ?
              t("settings.title") :
              ""}
                </Text>
              </View> :

          <>
                {}
                <View style={s.headerLeft}>
                  <View style={s.logoWrap}>
                    <LogoShield size={26} />
                  </View>
                  <View style={s.headerTitleWrap}>
                    <View style={s.headerTitleRow}>
                      <Text style={s.headerTitle}>{APP_NAME}</Text>
                      {isPremium ? <TouchableOpacity
                    onPress={() => navigation.navigate("Premium" as any)}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                    
                          <IconCrown size={13} color={C.accent} />
                        </TouchableOpacity> : null}
                    </View>
                    {address &&
                <View style={s.walletRow}>
                        <View style={s.walletDot} />
                        <Text style={s.walletAddress}>
                          {address.slice(0, 5)}
                          {"\u2026"}
                          {address.slice(-4)}
                        </Text>
                      </View>
                }
                  </View>
                </View>

                {}
                <View style={s.headerRight}>
                  <TouchableOpacity
                style={s.iconBtn}
                accessibilityLabel={t("common.search")}
                onPress={() => setQuickSearchVisible(true)}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                
                    <IconSearch size={16} color={C.textMuted} />
                  </TouchableOpacity>

                  <View style={s.headerDivider} />

                  <TouchableOpacity
                style={s.iconBtn}
                accessibilityLabel={t("tabs.settings")}
                onPress={() => setViewState("settings")}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                
                    <IconSettings size={15} color={C.textMuted} />
                  </TouchableOpacity>
                </View>
              </>
          }
          </View>

        {}
        <SyncStatusBar />

        {}
        <Animated.View
          style={[
          s.content,
          { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]
          }>
          
          {}
          <View
            style={[s.tabFade, activeTab !== "list" && s.hiddenTab]}
            pointerEvents={activeTab === "list" ? "auto" : "none"}>
            
            <ListScreen embedded fabRef={fabRef} />
          </View>
          {activeTab === "security" && viewState !== "cloud" &&
          <View style={s.tabFade}>
              <SecurityScreen />
            </View>
          }
          {activeTab === "totp" &&
          <View style={s.tabFade}>
              <TOTPScreen />
            </View>
          }
          {activeTab === "security" && viewState === "cloud" &&
          <View style={s.tabFade}>
              <CloudScreen embedded />
            </View>
          }
          {viewState === "settings" &&
          <View style={s.tabFade}>
              <SettingsScreen embedded />
            </View>
          }
        </Animated.View>
      </SafeAreaView>

      <View
        style={[s.tabBar, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        
        <TabBarItem
          icon={IconLock}
          label={t("tabs.vault")}
          active={activeTab === "list"}
          onPress={() => switchTab("list")} />
        
        <TabBarItem
          icon={IconClock}
          label={t("tabs.totp")}
          active={activeTab === "totp"}
          onPress={() => switchTab("totp")} />
        
        <TabBarItem
          icon={IconZap}
          label={t("tabs.tools")}
          active={activeTab === "security"}
          onPress={() => switchTab("security")} />
        
        
      </View>

      <QuickSearchModal
        visible={quickSearchVisible}
        onClose={() => setQuickSearchVisible(false)} />
      <BackupPromptModal
        visible={backupPromptVisible}
        onDone={() => setBackupPromptVisible(false)} />
      <BiometricOfferPromptModal
        visible={biometricOfferVisible}
        onDone={() => setBiometricOfferVisible(false)} />

    </View>);

}

const MainTabsStyles = () => StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg },
  safeTop: { flex: 1 },


  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
    backgroundColor: C.surface,
    ...shadows.header
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    gap: 10
  },
  logoWrap: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center"
  },
  headerTitleWrap: {
    justifyContent: "center"
  },
  headerTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: C.text,
    letterSpacing: -0.3
  },
  walletRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 2
  },
  walletDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#10b981"
  },
  walletAddress: {
    fontSize: 10,
    color: C.textMuted,
    fontFamily: "monospace",
    letterSpacing: 0.5
  },
  headerRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4
  },
  headerDivider: {
    width: 1,
    height: 16,
    backgroundColor: C.border,
    marginHorizontal: 2
  },
  iconBtn: {
    width: 34,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
    backgroundColor: C.surfaceHover
  },


  content: { flex: 1, minHeight: 0, position: "relative" as const },
  tabFade: { ...StyleSheet.absoluteFillObject },
  hiddenTab: { opacity: 0, zIndex: -1 },


  tabBar: {
    flexDirection: "row",
    borderTopWidth: 1,
    borderTopColor: C.border,
    backgroundColor: C.surface,
    paddingTop: 8,
    minHeight: 58,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.18,
    shadowRadius: 10,
    elevation: 14
  },
  tabBarItem: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 44,
    paddingVertical: 2
  },
  tabBarItemInner: {
    flex: 1,
    width: "100%",
    alignItems: "center",
    justifyContent: "center",
    gap: 3
  },
  tabBarItemPressed: {
    opacity: 0.85,
    transform: [{ scale: 0.94 }]
  },
  tabBarIconWrap: {
    alignItems: "center",
    justifyContent: "center",
    position: "relative" as const
  },
  tabBarDot: {
    position: "absolute" as const,
    bottom: -4,
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: C.accent
  },
  tabBarLabel: {
    fontSize: 10,
    color: C.textMuted,
    fontWeight: "500",
    marginTop: 1
  },
  tabBarLabelActive: {
    color: C.accent,
    fontWeight: "700"
  }
});