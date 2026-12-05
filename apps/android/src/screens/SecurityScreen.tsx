import React, { useEffect, useRef } from "react";
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, Animated } from "react-native";
import { useNavigation, type NavigationProp } from "@react-navigation/native";
import { useVault } from "../context/VaultContext";
import { useLocale } from "../context/LocaleContext";
import { usePremium } from "../context/PremiumContext";
import { C, R, shadows, useThemedStyles } from "../theme";
import { Zap, Activity, ShieldAlert, Share2, FileText, BrainCircuit, Cloud } from "lucide-react-native";
import { hapticLight } from "../lib/haptics";
import type { RootStackParamList } from "../navigation/RootNavigator";






function ToolCard({
  Icon,
  iconColor,
  iconBg,
  title,
  hint,
  onPress,
  delay = 0








}: {Icon: typeof Zap;iconColor: string;iconBg: string;title: string;hint: string;onPress: () => void;delay?: number;}) {
  const s = useThemedStyles(() => SecurityStyles());
  const scaleAnim = useRef(new Animated.Value(0.9)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(20)).current;

  useEffect(() => {
    Animated.parallel([
    Animated.timing(opacityAnim, {
      toValue: 1,
      duration: 350,
      delay,
      useNativeDriver: true
    }),
    Animated.spring(scaleAnim, {
      toValue: 1,
      delay,
      useNativeDriver: true,
      tension: 60,
      friction: 10
    }),
    Animated.timing(slideAnim, {
      toValue: 0,
      duration: 350,
      delay,
      useNativeDriver: true
    })]
    ).start();
  }, []);

  return (
    <Animated.View style={{ opacity: opacityAnim, transform: [{ scale: scaleAnim }, { translateY: slideAnim }] }}>
      <TouchableOpacity
        style={s.toolCard}
        onPress={() => {hapticLight();onPress();}}
        activeOpacity={0.8}>
        
        <View style={[s.toolIconBox, { backgroundColor: iconBg }]}>
          <Icon size={22} color={iconColor} strokeWidth={2} />
        </View>
        <View style={s.toolCardBody}>
          <Text style={s.toolCardTitle}>{title}</Text>
          <Text style={s.toolCardHint} numberOfLines={2}>{hint}</Text>
        </View>
        <View style={s.toolChevron}>
          <Text style={s.toolChevronText}>{"\u203A"}</Text>
        </View>
      </TouchableOpacity>
    </Animated.View>);

}

export default function SecurityScreen() {
  const s = useThemedStyles(() => SecurityStyles());
  const { setViewState } = useVault();
  const { t, locale } = useLocale();
  const { isPremium } = usePremium();
  const navigation = useNavigation<NavigationProp<RootStackParamList>>();


  const headerOpacity = useRef(new Animated.Value(0)).current;
  const headerSlide = useRef(new Animated.Value(-10)).current;

  useEffect(() => {
    Animated.parallel([
    Animated.timing(headerOpacity, { toValue: 1, duration: 400, useNativeDriver: true }),
    Animated.spring(headerSlide, { toValue: 0, useNativeDriver: true, tension: 60, friction: 12 })]
    ).start();
  }, []);

  return (
    <ScrollView
      style={s.container}
      contentContainerStyle={s.content}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      showsVerticalScrollIndicator={false}>
      
      {}
      <Animated.View style={[s.sectionHeader, { opacity: headerOpacity, transform: [{ translateY: headerSlide }] }]}>
        <Text style={s.sectionTitle}>{t("vault.securityTools")}</Text>
        <Text style={s.sectionSubtitle}>
          {t("securityHealthDetails.subtitle")}
        </Text>
      </Animated.View>

      {}
      <View style={s.cardsContainer}>
        <ToolCard
          Icon={Zap}
          iconColor={C.accent}
          iconBg={C.accentSoft}
          title={t("vault.generator")}
          hint={t("generator.subtitle")}
          onPress={() => navigation.navigate("Generator")}
          delay={80} />
        
        <ToolCard
          Icon={Activity}
          iconColor={C.accent}
          iconBg={C.accentSoft}
          title={t("vault.securityHealth")}
          hint={t("securityHealthDetails.subtitle")}
          onPress={() => navigation.navigate("PasswordHealth")}
          delay={160} />
        
        <ToolCard
          Icon={ShieldAlert}
          iconColor={C.accent}
          iconBg={C.accentSoft}
          title={t("vault.breachScanner")}
          hint={t("breachScanner.subtitle")}
          onPress={() => navigation.navigate("BreachScanner")}
          delay={240} />
        
        <ToolCard
          Icon={BrainCircuit}
          iconColor={C.accent}
          iconBg={C.accentSoft}
          title={locale === "fr" ? "Auto-Tag IA" : "AI Auto-Tag"}
          hint={locale === "fr" ?
          "Categorisez automatiquement vos entrees avec l'IA" :
          "Automatically categorize your vault entries using AI"}
          onPress={() => navigation.navigate("AutoTag" as any)}
          delay={320} />
        
      </View>

      {}
      <View style={s.servicesDivider} />
      <Animated.View style={[s.sectionHeader, { opacity: headerOpacity, transform: [{ translateY: headerSlide }] }]}>
        <Text style={s.sectionTitle}>{t("tools.servicesTitle") || "Services"}</Text>
        <Text style={s.sectionSubtitle}>
          {t("tools.servicesSubtitle") || "Sharing and secure storage"}
        </Text>
      </Animated.View>

      {}
      <View style={s.cardsContainer}>
        <ToolCard
          Icon={Share2}
          iconColor={C.accent}
          iconBg={C.accentSoft}
          title={t("share.quickShareTitle") || "Secure Share"}
          hint={t("tools.shareHint") || "Links, notes and files encrypted with PIN"}
          onPress={() => navigation.navigate("QuickShareScreen" as any, { isPremium })}
          delay={320} />
        
        <ToolCard
          Icon={FileText}
          iconColor={C.accent}
          iconBg={C.accentSoft}
          title={t("tabs.secureDocs") || "Secure Documents"}
          hint={t("tools.docsHint") || "Store your sensitive documents encrypted"}
          onPress={() => navigation.navigate("DocumentVault" as any)}
          delay={400} />
        
        <ToolCard
          Icon={Cloud}
          iconColor={C.accent}
          iconBg={C.accentSoft}
          title={t("cloud.title")}
          hint={t("cloud.emptySub")}
          onPress={() => setViewState("cloud")}
          delay={480} />
        
      </View>
    </ScrollView>);

}

const SecurityStyles = () => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: C.bg
  },
  content: {
    paddingTop: 20,
    paddingHorizontal: 16,
    paddingBottom: 60
  },


  sectionHeader: {
    marginBottom: 20,
    paddingHorizontal: 4
  },
  sectionTitle: {
    fontSize: 22,
    fontWeight: "800",
    color: C.text,
    letterSpacing: -0.5,
    marginBottom: 6
  },
  sectionSubtitle: {
    fontSize: 14,
    color: C.textMuted,
    lineHeight: 20
  },


  cardsContainer: {
    gap: 12
  },


  servicesDivider: {
    height: 1,
    backgroundColor: C.border,
    marginVertical: 24,
    marginHorizontal: 4
  },


  toolCard: {
    flexDirection: "row",
    alignItems: "center",
    padding: 18,
    backgroundColor: C.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: C.border,
    ...shadows.card
  },

  toolIconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 14
  },

  toolCardBody: {
    flex: 1
  },

  toolCardTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: C.text,
    marginBottom: 3
  },

  toolCardHint: {
    fontSize: 13,
    color: C.textMuted,
    lineHeight: 18
  },

  toolChevron: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: "rgba(255,255,255,0.04)",
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 8
  },
  toolChevronText: {
    fontSize: 20,
    color: "rgba(255,255,255,0.25)",
    fontWeight: "300"
  }
});