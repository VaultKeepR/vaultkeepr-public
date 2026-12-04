import { getDeviceLimitForTier } from "@vaultkeepr/premium";
import React, { useState, useEffect, useRef } from "react";
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator, Alert, ScrollView, Platform, Linking, Animated } from "react-native";
import { useNavigation } from "@react-navigation/native";
import { copyWithAutoClear } from "../lib/secureClipboard";
import { SafeAreaView } from "react-native-safe-area-context";
import { usePremium } from "../context/PremiumContext";
import { useVault } from "../context/VaultContext";
import { useLocale } from "../context/LocaleContext";
import { useWallet } from "../context/WalletContext";
import { C, R, shadows, useThemedStyles } from "../theme";
import { IconChevronLeft, IconCrown, IconTrash, IconSmartphone, IconShield, IconCloud, IconZap, IconCheck } from "../components/Icons";

type TierKey = "premium" | "pro" | "ultimate";

const TIER_COLORS: Record<TierKey, string> = {
  premium: C.accent,
  pro: C.accent,
  ultimate: C.accent
};

export default function PremiumScreen() {
  const styles = useThemedStyles(() => PremiumStyles());
  const { locale, t } = useLocale();
  const navigation = useNavigation();
  const { setViewState, vault } = useVault();
  const {
    isPremium,
    premiumUntil,
    loading,
    yearlyProduct,
    monthlyProduct,
    allProducts,
    licenseKey: generatedKey,
    devices,
    error,
    purchasePremium,
    restorePurchases,
    removeDevice
  } = usePremium();
  const myTier = usePremium().tier;
  const { address } = useWallet();

  const [billing, setBilling] = useState<"year" | "month">("year");
  const [selectedTier, setSelectedTier] = useState<TierKey>("premium");
  const [purchasing, setPurchasing] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [thisDeviceId, setThisDeviceId] = useState<string | null>(null);
  const hasAutoSynced = useRef(false);
  const [syncFailed, setSyncFailed] = useState(false);
  const wasPurchasing = useRef(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const successScale = useRef(new Animated.Value(0)).current;
  const successOpacity = useRef(new Animated.Value(0)).current;


  useEffect(() => {
    if (purchasing) wasPurchasing.current = true;
  }, [purchasing]);


  useEffect(() => {
    if (isPremium && wasPurchasing.current && !purchasing) {
      wasPurchasing.current = false;
      setShowSuccess(true);
      Animated.parallel([
      Animated.spring(successScale, { toValue: 1, friction: 4, tension: 60, useNativeDriver: true }),
      Animated.timing(successOpacity, { toValue: 1, duration: 400, useNativeDriver: true })]
      ).start();
    }
  }, [isPremium, purchasing]);


  useEffect(() => {

    if (__DEV__) return;

    if (isPremium && !generatedKey && !loading && !hasAutoSynced.current && !address) {
      hasAutoSynced.current = true;
      setRestoring(true);
      setSyncFailed(false);
      restorePurchases().finally(() => {
        setTimeout(() => {
          setRestoring(false);
          setSyncFailed(true);
        }, 8000);
      });
    }
  }, [isPremium, generatedKey, loading, restorePurchases, address]);

  const handleRemoveDevice = async (devId: string) => {
    Alert.alert(
      t("premium.revokeDeviceTitle"),
      t("premium.revokeDeviceConfirm"),
      [
      { text: t("common.cancel"), style: "cancel" },
      {
        text: t("common.revoke"),
        style: "destructive",
        onPress: async () => {
          const res = await removeDevice(devId);
          if (!res.ok) Alert.alert(t("common.error"), res.error);
        }
      }]

    );
  };

  const goBack = () => navigation.goBack();

  const handlePurchase = async () => {
    setPurchasing(true);
    const res = await purchasePremium(selectedTier, billing);
    setPurchasing(false);
    if (res.ok) {
      setShowSuccess(true);
      Animated.parallel([
      Animated.spring(successScale, { toValue: 1, friction: 4, tension: 60, useNativeDriver: true }),
      Animated.timing(successOpacity, { toValue: 1, duration: 400, useNativeDriver: true })]
      ).start();
    }
  };

  const handleRestore = async () => {
    setRestoring(true);
    const res = await restorePurchases();
    setRestoring(false);
    if (res.ok) {
      setShowSuccess(true);
      Animated.parallel([
      Animated.spring(successScale, { toValue: 1, friction: 4, tension: 60, useNativeDriver: true }),
      Animated.timing(successOpacity, { toValue: 1, duration: 400, useNativeDriver: true })]
      ).start();
    }
  };



  const formatDate = (iso: string) => {
    try {
      return new Date(iso).toLocaleDateString(locale === "fr" ? "fr-FR" : "en-US", { day: "numeric", month: "long", year: "numeric" });
    } catch {
      return iso;
    }
  };

  const handleCopyKey = async () => {
    if (!generatedKey) return;
    await copyWithAutoClear(generatedKey);
    Alert.alert(
      t("common.copied"),
      t("premiumAlerts.keyCopied")
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={goBack} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <IconChevronLeft size={22} color={C.accent} />
            <Text style={styles.backButtonText}>{t("common.back")}</Text>
          </View>
        </TouchableOpacity>
        <Text style={styles.title}>{t("premium.title")}</Text>
      </View>

      {showSuccess ?
      <View style={styles.successContainer}>
          <Animated.View style={[
        styles.successIconWrap,
        { transform: [{ scale: successScale }], opacity: successOpacity }]
        }>
            <View style={styles.successCircle}>
              <IconCheck size={48} color="#fff" />
            </View>
          </Animated.View>
          <Animated.View style={{ opacity: successOpacity, alignItems: "center", gap: 8 }}>
            <Text style={styles.successTitle}>{t("premium.successTitle")}</Text>
            <Text style={styles.successDesc}>{t("premium.successDesc")}</Text>
            <TouchableOpacity
            style={styles.successBtn}
            onPress={goBack}
            activeOpacity={0.85}>
            
              <Text style={styles.successBtnText}>{t("premium.successContinue")}</Text>
            </TouchableOpacity>
          </Animated.View>
        </View> :

      <ScrollView contentContainerStyle={styles.scrollContent}>


        <View style={styles.badge}>
          <IconCrown color={C.accent} size={48} />
          <Text style={styles.badgeTitle}>{t("premium.badgeTitle")}</Text>
          <Text style={styles.badgeSub}>{t("premium.badgeSub")}</Text>
        </View>

        {loading ?
        <ActivityIndicator color={C.accent} style={{ marginVertical: 32 }} /> :
        isPremium && premiumUntil ?
        <View style={{ gap: 20 }}>
            {}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>{t("premium.status")}</Text>
              <View style={styles.statusRow}>
                <Text style={styles.statusLabel}>{t("premium.activeUntil")}</Text>
                <Text style={styles.statusDate}>{formatDate(premiumUntil)}</Text>
              </View>
            </View>

            {}
            {devices.length > 0 &&
          <View style={styles.section}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 12 }}>
                  <IconSmartphone size={18} color={C.textMuted} />
                  <Text style={styles.sectionTitle}>
                    {t("premium.connectedDevices")} ({devices.length}/{getDeviceLimitForTier(myTier)})
                  </Text>
                </View>
                {devices.map((dev, idx) =>
            <View key={dev.deviceId} style={[styles.deviceRow, idx === 0 && { borderTopWidth: 0 }]}>
                      <View style={styles.deviceInfo}>
                        <Text style={styles.deviceName} numberOfLines={1}>{dev.label || (dev.platform === "ios" ? "iPhone/iPad" : "Web/Extension")}</Text>
                        <Text style={styles.deviceLastSeen}>{t("premium.lastSeen")}: {new Date(dev.lastSeenAt).toLocaleDateString()}</Text>
                      </View>
                      {dev.deviceId === thisDeviceId ?
              <View style={styles.thisDeviceBadge}>
                           <Text style={styles.thisDeviceText}>{t("premium.thisDevice")}</Text>
                        </View> :

              <TouchableOpacity onPress={() => handleRemoveDevice(dev.deviceId)} style={{ padding: 8 }}>
                           <IconTrash color={C.destructive} size={18} />
                        </TouchableOpacity>
              }
                   </View>
            )}
              </View>
          }

            {}
            {generatedKey ?
          <View style={[styles.section, { borderColor: C.accent, borderWidth: 1 }]}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 12 }}>
                  <IconShield size={18} color={C.accent} />
                  <Text style={[styles.sectionTitle, { color: C.text }]}>
                    {t("premium.yourLicenseKey")}
                  </Text>
                </View>
                <Text style={styles.hint}>
                  {t("premium.licenseCrossPlatformDesc")}
                </Text>
                <View style={styles.keyRow}>
                  <Text style={styles.keyText} selectable>{generatedKey}</Text>
                  <TouchableOpacity
                style={styles.copyBtn}
                onPress={handleCopyKey}
                activeOpacity={0.7}>
                
                    <Text style={styles.copyBtnText}>
                      {t("common.copy")}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View> :
          null}

            {}
            {!generatedKey &&
          <View style={[styles.section, { gap: 10 }]}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 4 }}>
                  <IconCheck size={18} color={"#10b981"} />
                  <Text style={[styles.sectionTitle, { color: C.text, marginBottom: 0 }]}>
                    {t("premium.appStoreActive")}
                  </Text>
                </View>
                <Text style={[styles.hint, { marginBottom: 4 }]}>
                  {t("premium.appStoreActiveDesc")}
                </Text>
                <TouchableOpacity
              style={[styles.button, { backgroundColor: C.surface, borderWidth: 1, borderColor: C.border, marginTop: 4 }]}
              onPress={async () => {
                setRestoring(true);
                setSyncFailed(false);
                await restorePurchases();
                setTimeout(() => {
                  setRestoring(false);
                  setSyncFailed(true);
                }, 8000);
              }}
              activeOpacity={0.8}>
              
                  {restoring && !syncFailed ?
              <ActivityIndicator color={C.textMuted} size="small" /> :

              <Text style={[styles.buttonText, { color: C.textMuted }]}>{t("premium.syncLicense")}</Text>
              }
                </TouchableOpacity>
              </View>
          }
          </View> :

        <>
            {}
            <View style={styles.billingToggle}>
              {(["year", "month"] as const).map((b) =>
            <TouchableOpacity
              key={b}
              style={[styles.billingBtn, billing === b && styles.billingBtnActive]}
              onPress={() => setBilling(b)}
              activeOpacity={0.8}>
              
                  <Text style={[styles.billingBtnText, billing === b && styles.billingBtnTextActive]}>
                    {b === "year" ? t("premium.planYearly") : t("premium.planMonthly")}
                  </Text>
                </TouchableOpacity>
            )}
            </View>

            {}
            {(["premium", "pro", "ultimate"] as TierKey[]).map((tier) => {
            const color = TIER_COLORS[tier];
            const isSelected = selectedTier === tier;
            const TierIcon = tier === "premium" ? IconCrown : tier === "pro" ? IconCloud : IconZap;
            const price = billing === "year" ? t(`premium.plan${tier.charAt(0).toUpperCase() + tier.slice(1)}PriceYearly` as any) : t(`premium.plan${tier.charAt(0).toUpperCase() + tier.slice(1)}Price` as any);
            const desc = t(`premium.plan${tier.charAt(0).toUpperCase() + tier.slice(1)}Desc` as any);

            return (
              <TouchableOpacity
                key={tier}
                style={[styles.tierCard, isSelected && { borderColor: color, borderWidth: 2 }]}
                onPress={() => setSelectedTier(tier)}
                activeOpacity={0.8}>
                
                  <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                      <TierIcon size={18} color={color} />
                      <Text style={[styles.tierName, { color }]}>
                        {t(`premium.plan${tier.charAt(0).toUpperCase() + tier.slice(1)}Name` as any)}
                      </Text>
                    </View>
                    <View style={[styles.tierRadio, isSelected && { borderColor: color }]}>
                      {isSelected && <View style={[styles.tierRadioDot, { backgroundColor: color }]} />}
                    </View>
                  </View>
                  <Text style={styles.tierPrice}>{price}</Text>
                  <Text style={styles.tierDesc}>{desc}</Text>
                </TouchableOpacity>);

          })}

            {}
            <TouchableOpacity
            style={[styles.buyBtn, { backgroundColor: TIER_COLORS[selectedTier] }]}
            onPress={handlePurchase}
            disabled={purchasing}
            activeOpacity={0.85}>
            
              {purchasing ?
            <ActivityIndicator color="#fff" /> :

            <Text style={styles.buyBtnText}>
                  {t("premium.choosePlan")}
                </Text>
            }
            </TouchableOpacity>

            {}
            <View style={styles.legalFooter}>
              <Text style={styles.legalText}>
                {t("premium.legalFooter")}
              </Text>
              <View style={styles.legalLinks}>
                <TouchableOpacity onPress={() => Linking.openURL("https://vaultkeepr.xyz/terms")}>
                  <Text style={styles.legalLink}>{t("premium.termsOfUse")}</Text>
                </TouchableOpacity>
                <Text style={styles.legalSeparator}>|</Text>
                <TouchableOpacity onPress={() => Linking.openURL("https://vaultkeepr.xyz/privacy")}>
                  <Text style={styles.legalLink}>{t("premium.privacyPolicy")}</Text>
                </TouchableOpacity>
              </View>
            </View>

            <TouchableOpacity
            style={styles.restoreBtn}
            onPress={handleRestore}
            disabled={restoring}>
            
              {restoring ?
            <ActivityIndicator color={C.textMuted} size="small" /> :

            <Text style={styles.restoreBtnText}>{t("premium.restorePurchases")}</Text>
            }
            </TouchableOpacity>
          </>
        }

        {error ? <Text style={styles.error}>{error}</Text> : null}
      </ScrollView>
      }
    </SafeAreaView>);

}

const PremiumStyles = () => StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    paddingVertical: 12,
    minHeight: 56,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
    backgroundColor: C.surface,
    ...(Platform.OS === "ios" ? shadows.header : { elevation: 4 })
  },
  backButton: {
    minWidth: 44,
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 12
  },
  backButtonText: { color: C.accent, fontSize: 17, fontWeight: "600" },
  title: {
    fontSize: 17,
    fontWeight: "700",
    color: C.text,
    marginLeft: 0,
    flex: 1,
    textAlign: "center",
    marginRight: 44
  },
  scrollContent: { padding: 20, paddingBottom: 120 },
  badge: {
    alignItems: "center",
    paddingVertical: 32,
    marginBottom: 8
  },
  badgeTitle: { fontSize: 24, fontWeight: "800", color: C.text, marginTop: 12, marginBottom: 4 },
  badgeSub: { fontSize: 15, color: C.textMuted, textAlign: "center" },

  section: {
    backgroundColor: C.surface,
    borderRadius: R.lg,
    padding: 16,
    borderWidth: 1,
    borderColor: C.border,
    marginBottom: 20
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: "600",
    color: C.textMuted,
    marginBottom: 12,
    textTransform: "uppercase",
    letterSpacing: 0.5
  },
  statusRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center"
  },
  statusLabel: { fontSize: 15, color: C.text },
  statusDate: { fontSize: 16, fontWeight: "700", color: C.accent },

  deviceRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.05)"
  },
  deviceInfo: { flex: 1 },
  deviceName: { fontSize: 15, fontWeight: "600", color: C.text },
  deviceLastSeen: { fontSize: 12, color: C.textMuted, marginTop: 2 },
  thisDeviceBadge: {
    backgroundColor: `${C.accent}22`,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: `${C.accent}44`
  },
  thisDeviceText: { fontSize: 11, fontWeight: "700", color: C.accent },

  keyRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginTop: 4
  },
  keyText: {
    flex: 1,
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
    fontSize: 14,
    fontWeight: "700",
    color: C.accent,
    backgroundColor: "rgba(0,0,0,0.2)",
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderRadius: R.md,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.05)"
  },
  copyBtn: {
    backgroundColor: C.accent,
    borderRadius: R.md,
    paddingHorizontal: 16,
    paddingVertical: 12,
    ...(Platform.OS === "ios" ? shadows.primaryBtn : {})
  },
  copyBtnText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#fff"
  },

  billingToggle: {
    flexDirection: "row",
    alignSelf: "center",
    borderRadius: R.lg,
    padding: 3,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    marginBottom: 20
  },
  billingBtn: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: R.md
  },
  billingBtnActive: {
    backgroundColor: C.accent
  },
  billingBtnText: {
    fontSize: 13,
    fontWeight: "700",
    color: C.textMuted
  },
  billingBtnTextActive: {
    color: "#fff"
  },
  tierCard: {
    backgroundColor: C.surface,
    borderRadius: R.lg,
    padding: 16,
    borderWidth: 1,
    borderColor: C.border,
    marginBottom: 12
  },
  tierName: {
    fontSize: 14,
    fontWeight: "800",
    textTransform: "uppercase",
    letterSpacing: 0.5
  },
  tierPrice: {
    fontSize: 20,
    fontWeight: "800",
    color: C.text,
    marginTop: 8
  },
  tierDesc: {
    fontSize: 12,
    color: C.textMuted,
    marginTop: 4
  },
  tierRadio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: C.textMuted,
    alignItems: "center",
    justifyContent: "center"
  },
  tierRadioDot: {
    width: 10,
    height: 10,
    borderRadius: 5
  },

  buyBtn: {
    backgroundColor: C.accent,
    borderRadius: R.md,
    paddingVertical: 18,
    alignItems: "center",
    marginBottom: 12,
    ...(Platform.OS === "ios" ? shadows.primaryBtn : {})
  },
  buyBtnText: { fontSize: 17, fontWeight: "800", color: "#fff" },
  noProduct: { fontSize: 14, color: C.textMuted, textAlign: "center", marginBottom: 12 },
  card: {
    backgroundColor: C.surface,
    borderRadius: R.lg,
    padding: 16,
    borderWidth: 1,
    borderColor: C.border,
    marginBottom: 16,
    ...shadows.card
  },
  restoreBtn: {
    paddingVertical: 12,
    alignItems: "center",
    marginBottom: 4
  },
  restoreBtnText: { fontSize: 15, color: C.textMuted, fontWeight: "600" },

  licenseBlock: {
    marginTop: 8,
    paddingTop: 32,
    borderTopWidth: 1,
    borderTopColor: C.border
  },
  input: {
    backgroundColor: "rgba(255,255,255,0.04)",
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: R.md,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
    color: C.text,
    marginTop: 16,
    marginBottom: 12
  },
  button: {
    backgroundColor: C.accent,
    paddingVertical: 14,
    borderRadius: R.md,
    alignItems: "center",
    marginTop: 4,
    ...(Platform.OS === "ios" ? shadows.primaryBtn : {})
  },
  buttonText: { color: "#fff", fontSize: 16, fontWeight: "700" },
  hint: { fontSize: 13, color: C.textMuted, lineHeight: 19 },
  licenseOk: { marginTop: 12, fontSize: 14, color: "#4ade80", textAlign: "center", fontWeight: "600" },
  licenseErr: { marginTop: 12, fontSize: 14, color: C.destructive, textAlign: "center", fontWeight: "600" },

  error: { marginTop: 16, fontSize: 14, color: C.destructive, textAlign: "center", fontWeight: "600" },

  legalFooter: {
    marginTop: 4,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: C.border,
    alignItems: "center"
  },
  legalText: {
    fontSize: 11,
    color: C.textMuted,
    textAlign: "center",
    lineHeight: 16,
    marginBottom: 10
  },
  legalLinks: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8
  },
  legalLink: {
    fontSize: 12,
    color: C.accent,
    fontWeight: "600",
    textDecorationLine: "underline"
  },
  legalSeparator: {
    fontSize: 12,
    color: C.textMuted
  },


  successContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
    gap: 28
  },
  successIconWrap: {
    marginBottom: 8
  },
  successCircle: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: "#10b981",
    alignItems: "center",
    justifyContent: "center"
  },
  successTitle: {
    fontSize: 26,
    fontWeight: "800",
    color: C.text,
    textAlign: "center",
    letterSpacing: -0.5
  },
  successDesc: {
    fontSize: 15,
    color: C.textMuted,
    textAlign: "center",
    lineHeight: 22,
    maxWidth: 280
  },
  successBtn: {
    backgroundColor: C.accent,
    borderRadius: R.md,
    paddingVertical: 16,
    paddingHorizontal: 48,
    marginTop: 12,
    ...shadows.primaryBtn
  },
  successBtnText: {
    fontSize: 17,
    fontWeight: "700",
    color: "#fff"
  }
});