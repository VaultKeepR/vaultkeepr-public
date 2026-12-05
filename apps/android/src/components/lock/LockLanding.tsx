import React, { useRef, useEffect, useCallback } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Animated,
  Platform } from
"react-native";
import { Plus, LogIn, Smartphone, ShieldCheck, Lock, Cloud, KeyRound, Upload } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { C, R, Glass, shadows, motion, useThemedStyles } from "../../theme";
import { LogoShield, IconSettings } from "../Icons";
import { CTAButton } from "./CTAButton";
import { FadeInView } from "../FadeInView";
import { useReduceMotion } from "../../hooks/useReduceMotion";
import { useLocale } from "../../context/LocaleContext";
import { APP_NAME, APP_SLOGAN } from "../../lib/branding";
import { useNavigation, type NavigationProp } from "@react-navigation/native";
import type { RootStackParamList } from "../../navigation/RootNavigator";

const LANG_BTN_WIDTH = 36;
const LANG_BTN_HEIGHT = 28;
const LANG_PILL_PAD = 3;

type LockScreen = "landing" | "create" | "unlock";

interface LockLandingProps {
  onNavigate: (screen: LockScreen) => void;
  hasStoredVault: boolean;
  onRestore?: () => void;
}

export function LockLanding({ onNavigate, hasStoredVault, onRestore }: LockLandingProps) {
  const s = useThemedStyles(() => LockLandingStyles());
  const { t, locale, setLocale } = useLocale();
  const navigation = useNavigation<NavigationProp<RootStackParamList>>();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReduceMotion();
  const logoScale = useRef(new Animated.Value(1)).current;
  const langSlide = useRef(new Animated.Value(locale === "en" ? 0 : 1)).current;

  useEffect(() => {
    Animated.timing(langSlide, {
      toValue: locale === "en" ? 0 : 1,
      duration: reduceMotion ? 0 : motion.duration,
      useNativeDriver: true
    }).start();
  }, [locale, reduceMotion, langSlide]);

  useEffect(() => {
    if (reduceMotion) return;
    const loop = Animated.loop(
      Animated.sequence([
      Animated.timing(logoScale, { toValue: 1.04, duration: 2000, useNativeDriver: true }),
      Animated.timing(logoScale, { toValue: 1, duration: 2000, useNativeDriver: true })]
      )
    );
    loop.start();
    return () => loop.stop();
  }, [reduceMotion, logoScale]);

  const slideTranslateX = langSlide.interpolate({
    inputRange: [0, 1],
    outputRange: [0, LANG_BTN_WIDTH]
  });

  return (
    <View style={s.container}>

      {}
      <TouchableOpacity
        style={[s.gearBtn, { top: insets.top }]}
        onPress={() => navigation.navigate("Settings")}
        hitSlop={{ top: 16, bottom: 16, left: 16, right: 16 }}
        accessibilityRole="button"
        accessibilityLabel={t("tabs.settings")}>
        
        <IconSettings size={22} color={C.textMuted} />
      </TouchableOpacity>

      {}
      <View style={[s.langToggle, { top: insets.top }]}>
        <View style={s.langTrack}>
          {}
          <Animated.View
            style={[
            s.langCapsule,
            { transform: [{ translateX: slideTranslateX }] }]
            } />
          
          <TouchableOpacity
            style={s.langBtn}
            onPress={() => setLocale("en")}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="English">
            
            <Text style={[s.langLabel, locale === "en" && s.langLabelActive]}>EN</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={s.langBtn}
            onPress={() => setLocale("fr")}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Francais">
            
            <Text style={[s.langLabel, locale === "fr" && s.langLabelActive]}>FR</Text>
          </TouchableOpacity>
        </View>
      </View>

      {}
      <FadeInView delay={reduceMotion ? 0 : 60} translateY={14} style={s.heroWrap}>
        <Animated.View style={{ transform: [{ scale: logoScale }] }}>
          <View style={s.logoContainer}>
            <LogoShield size={76} />
          </View>
        </Animated.View>

        <Text style={s.appName}>{APP_NAME}</Text>
        <Text style={s.tagline}>{APP_SLOGAN}</Text>
      </FadeInView>

      {}
      <FadeInView delay={reduceMotion ? 0 : 100} translateY={8} style={s.featuresWrap}>
        <View style={s.featureRow}>
          <View style={s.featureItem}>
            <View style={[s.featureIcon, { backgroundColor: C.accentSoft }]}>
              <ShieldCheck size={16} color={C.accent} strokeWidth={2} />
            </View>
            <Text style={s.featureLabel}>{t("common.featurePillNoAccount")}</Text>
          </View>
          <View style={s.featureSep} />
          <View style={s.featureItem}>
            <View style={[s.featureIcon, { backgroundColor: "rgba(227,106,100,0.12)" }]}>
              <Lock size={16} color={C.accent} strokeWidth={2} />
            </View>
            <Text style={s.featureLabel}>{t("common.featurePillEncryption")}</Text>
          </View>
          <View style={s.featureSep} />
          <View style={s.featureItem}>
            <View style={[s.featureIcon, { backgroundColor: C.accentSoft }]}>
              <Cloud size={16} color={C.accent} strokeWidth={2} />
            </View>
            <Text style={s.featureLabel}>{t("common.featurePillMultiDevice")}</Text>
          </View>
        </View>
      </FadeInView>

      {}
      <FadeInView delay={reduceMotion ? 0 : 140} translateY={10} style={s.ctasWrap}>
        <CTAButton
          icon={<Plus size={18} color={C.accent} strokeWidth={2.5} />}
          label={t("onboarding.landingCreateBtn")}
          onPress={() => onNavigate("create")}
          variant="primary" />
        
        <CTAButton
          icon={<LogIn size={18} color={C.textMuted} strokeWidth={2} />}
          label={t("onboarding.landingUnlockBtn")}
          onPress={() => onNavigate(hasStoredVault ? "unlock" : "unlock")}
          variant="secondary" />

        <CTAButton
          icon={<Upload size={18} color={C.textMuted} strokeWidth={2} />}
          label={t("onboarding.landingRestoreBtn")}
          onPress={() => onRestore?.()}
          variant="secondary" />
        
      </FadeInView>

      {}
      <FadeInView delay={reduceMotion ? 0 : 180} translateY={6} style={s.footerWrap}>
        {}
        <View style={s.securityBadge}>
          <KeyRound size={11} color={C.textMuted} strokeWidth={2} />
          <Text style={s.securityText}>
            {t("onboarding.landingSubtitle")}
          </Text>
        </View>

        {}
        <View style={s.recoveryRow}>
          <TouchableOpacity
            style={s.syncLink}
            onPress={() => navigation.navigate("SyncScanner" as any)}
            activeOpacity={0.7}>
            
            <Smartphone size={13} color={C.textMuted} strokeWidth={2} />
            <Text style={s.syncText}>{t("onboarding.landingDeviceSync")}</Text>
          </TouchableOpacity>

          <View style={s.recoveryDot} />

          <TouchableOpacity
            style={s.syncLink}
            onPress={() => onNavigate("unlock")}
            activeOpacity={0.7}>
            
            <Cloud size={13} color={C.textMuted} strokeWidth={2} />
            <Text style={s.syncText}>{t("sync.loadFromIpfs")}</Text>
          </TouchableOpacity>

          <View style={s.recoveryDot} />

          <TouchableOpacity
            style={s.syncLink}
            onPress={() => navigation.navigate("FragmentedRecovery" as any)}
            activeOpacity={0.7}>
            
            <ShieldCheck size={13} color={C.textMuted} strokeWidth={2} />
            <Text style={s.syncText}>{t("fragmented.recoveryTitle")}</Text>
          </TouchableOpacity>
        </View>
      </FadeInView>
    </View>);

}

const LockLandingStyles = () => StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 28,
    paddingBottom: 24
  },
  gearBtn: {
    position: "absolute",
    right: 20,
    zIndex: 100,
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 22,
    backgroundColor: "rgba(255,255,255,0.05)"
  },
  langToggle: {
    position: "absolute",
    left: 20,
    zIndex: 100,
    flexDirection: "row",
    alignItems: "center",
    height: 44
  },
  langTrack: {
    flexDirection: "row",
    alignItems: "center",
    width: LANG_BTN_WIDTH * 2 + LANG_PILL_PAD * 2,
    height: LANG_BTN_HEIGHT + LANG_PILL_PAD * 2,
    borderRadius: (LANG_BTN_HEIGHT + LANG_PILL_PAD * 2) / 2,
    backgroundColor: "rgba(255,255,255,0.06)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
    padding: LANG_PILL_PAD
  },
  langCapsule: {
    position: "absolute",
    top: LANG_PILL_PAD,
    left: LANG_PILL_PAD,
    width: LANG_BTN_WIDTH,
    height: LANG_BTN_HEIGHT,
    borderRadius: LANG_BTN_HEIGHT / 2,
    backgroundColor: C.accentSoft,
    borderWidth: 1,
    borderColor: "rgba(227,106,100,0.25)"
  },
  langBtn: {
    width: LANG_BTN_WIDTH,
    height: LANG_BTN_HEIGHT,
    alignItems: "center",
    justifyContent: "center"
  },
  langLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: C.textMuted,
    letterSpacing: 0.5
  },
  langLabelActive: {
    color: C.accent
  },
  heroWrap: {
    alignItems: "center",
    marginBottom: 24
  },
  logoContainer: {
    width: 84,
    height: 84,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
    ...shadows.logo
  },
  appName: {
    fontSize: 28,
    fontWeight: "700",
    color: C.text,
    letterSpacing: -1,
    marginBottom: 4,
    textAlign: "center"
  },
  tagline: {
    fontSize: 13,
    color: C.textMuted,
    textAlign: "center",
    letterSpacing: 0.5,
    fontWeight: "500",
    lineHeight: 20
  },


  featuresWrap: {
    width: "100%",
    maxWidth: 320,
    marginBottom: 28
  },
  featureRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.03)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.06)",
    borderRadius: R.lg,
    paddingVertical: 14,
    paddingHorizontal: 8
  },
  featureItem: {
    flex: 1,
    alignItems: "center",
    gap: 6
  },
  featureIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center"
  },
  featureLabel: {
    fontSize: 10,
    fontWeight: "600",
    color: C.textMuted,
    letterSpacing: 0.3,
    textAlign: "center"
  },
  featureSep: {
    width: 1,
    height: 28,
    backgroundColor: "rgba(255,255,255,0.06)"
  },


  ctasWrap: {
    width: "100%",
    maxWidth: 320,
    gap: 12
  },


  footerWrap: {
    marginTop: "auto",
    paddingTop: 20,
    alignItems: "center",
    gap: 14
  },
  securityBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(255,255,255,0.03)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.06)",
    borderRadius: 20,
    paddingVertical: 6,
    paddingHorizontal: 14
  },
  securityText: {
    fontSize: 11,
    color: C.textMuted,
    fontWeight: "500"
  },
  syncLink: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6
  },
  syncText: {
    fontSize: 12,
    color: C.textMuted,
    textDecorationLine: "underline",
    textDecorationColor: C.textMuted,
    fontWeight: "500"
  },
  recoveryRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flexWrap: "wrap",
    justifyContent: "center"
  },
  recoveryDot: {
    width: 3,
    height: 3,
    borderRadius: 1.5,
    backgroundColor: "rgba(255,255,255,0.15)"
  }
});