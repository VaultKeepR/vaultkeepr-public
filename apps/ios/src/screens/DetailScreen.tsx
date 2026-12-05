import React, { useState, useEffect } from "react";
import { useNavigation, type NavigationProp } from "@react-navigation/native";
import type { RootStackParamList } from "../navigation/RootNavigator";
import { hapticMedium, hapticHeavy } from "../lib/haptics";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ActionSheetIOS,
  Platform } from
"react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useVault } from "../context/VaultContext";
import { usePremium } from "../context/PremiumContext";
import { useLocale } from "../context/LocaleContext";
import { Eye, EyeOff } from "lucide-react-native";
import {
  useDemoMode,
  DEMO_USERNAME,
  DEMO_EMAIL,
  DEMO_PASSWORD,
  DEMO_NOTES,
  DEMO_CARD_NUMBER,
  DEMO_CARDHOLDER } from
"../context/DemoContext";
import {
  getTOTPCode,
  getTOTPRemainingSeconds,
  maskCardNumber,
  formatCardNumber,
  getCardBrand,
  CARD_BRAND_LABELS,
  type TOTPAlgorithm } from
"@vaultkeepr/core";
import { getEntryTitle } from "../lib/entryLabel";
import { copyWithAutoClear } from "../lib/secureClipboard";
import { parseSeedNotes } from "../lib/seedHelpers";
import { apiKeyDaysLeft } from "../lib/entryBuilders";
import { C, R, shadows, useThemedStyles } from "../theme";
import { FadeInView } from "../components/FadeInView";
import {
  IconChevronLeft,
  IconCheck,
  IconIdCard,
  IconCopy,
  IconShare } from
"../components/Icons";
import { CardBrandLogo } from "../components/CardBrandLogo";
import { ColoredPassword } from "../components/ColoredPassword";
import Svg, { Circle } from "react-native-svg";
import { useSecureScreen } from "../hooks/useSecureScreen";

function FieldCard({
  label,
  value,
  masked,
  customMask,
  onToggle,
  onCopy,
  mono,
  dim,
  colored










}: {label: string;value: string;masked?: boolean;customMask?: boolean;onToggle?: () => void;onCopy?: () => void;mono?: boolean;dim?: boolean;colored?: boolean;}) {
  const { t } = useLocale();
  useSecureScreen();
  const fc = useThemedStyles(() => FieldCardStyles());
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (!value || !onCopy) return;
    onCopy();
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <View style={fc.card}>
      <View style={fc.top}>
        <Text style={fc.label}>{label}</Text>
        <View style={fc.actions}>
          {onToggle &&
          <TouchableOpacity style={fc.actionBtn} onPress={onToggle}>
              <Text style={fc.actionText}>
                {masked ? t("detailScreen.show") : t("detailScreen.hide")}
              </Text>
            </TouchableOpacity>
          }
          {onCopy &&
          <TouchableOpacity
            style={[fc.actionBtn, copied && fc.actionBtnCopied]}
            onPress={handleCopy}>
            
              <View
              style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              
                {copied ? <IconCheck size={14} color={C.accent} /> : null}
                <Text style={[fc.actionText, copied && fc.actionTextCopied]}>
                  {copied ? t("common.copied") : t("common.copy")}
                </Text>
              </View>
            </TouchableOpacity>
          }
        </View>
      </View>
      {masked && !customMask ?
      <Text style={[fc.value, fc.valueMono]} numberOfLines={1}>
          {"••••••••••••"}
        </Text> :
      colored ?
      <ColoredPassword text={value} /> :

      <Text
        style={[fc.value, mono && fc.valueMono, dim && fc.valueDim]}
        numberOfLines={undefined}>
        
          {value}
        </Text>
      }
    </View>);

}

const FieldCardStyles = () => StyleSheet.create({
  card: {
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: R.md,
    padding: 14,
    marginBottom: 10,
    ...shadows.card
  },
  top: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 6
  },
  label: {
    fontSize: 11,
    fontWeight: "600",
    color: C.textMuted,
    textTransform: "uppercase",
    letterSpacing: 0.6
  },
  actions: { flexDirection: "row", gap: 6 },
  actionBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: R.sm,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: "transparent"
  },
  actionBtnCopied: { borderColor: C.accent, backgroundColor: C.accentSoft },
  actionText: { fontSize: 11, color: C.textMuted, fontWeight: "500" },
  actionTextCopied: { color: C.accent },
  value: {
    fontSize: 15,
    color: C.text,
    lineHeight: 22
  },
  valueMono: { fontVariant: ["tabular-nums"], letterSpacing: 1 },
  valueDim: { color: C.textMuted }
});

function TotpCard({
  secret,
  algorithm



}: {secret: string;algorithm?: string;}) {
  const { t } = useLocale();
  const fc = useThemedStyles(() => FieldCardStyles());
  const tot = useThemedStyles(() => TotpCardStyles());
  const [code, setCode] = useState("");
  const [secs, setSecs] = useState(30);
  const [pct, setPct] = useState(1);
  const [copied, setCopied] = useState(false);

  React.useEffect(() => {
    const refresh = () => {
      setCode(getTOTPCode(secret, algorithm as TOTPAlgorithm));
      const now = Date.now();
      const msRemaining = 30000 - now % 30000;
      setPct(msRemaining / 30000);
      setSecs(Math.ceil(msRemaining / 1000));
    };
    refresh();
    const t = setInterval(refresh, 100);
    return () => clearInterval(t);
  }, [secret]);

  const handleCopy = async () => {
    await copyWithAutoClear(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const color = secs <= 5 ? C.destructive : secs <= 10 ? "#e09030" : C.accent;
  const size = 36;
  const strokeWidth = 3;
  const r = (size - strokeWidth * 2) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ - pct * circ;

  return (
    <TouchableOpacity
      activeOpacity={0.7}
      onPress={handleCopy}
      style={[fc.card, { flexDirection: "row", alignItems: "center", gap: 14 }]}>
      
      <View style={{ flex: 1 }}>
        <View style={fc.top}>
          <Text style={fc.label}>{t("vault.totp")}</Text>
          <View style={[fc.actionBtn, copied && fc.actionBtnCopied]}>
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              
              {copied ? <IconCheck size={14} color={C.accent} /> : null}
              <Text style={[fc.actionText, copied && fc.actionTextCopied]}>
                {copied ? t("common.copied") : t("common.tapToCopy")}
              </Text>
            </View>
          </View>
        </View>
        <Text style={[fc.value, fc.valueMono, { fontSize: 22, color }]}>
          {code || "······"}
        </Text>
      </View>

      <View
        style={{
          width: size,
          height: size,
          alignItems: "center",
          justifyContent: "center",
          position: "relative"
        }}>
        
        <Svg
          width={size}
          height={size}
          style={{ transform: [{ rotate: "-90deg" }], position: "absolute" }}>
          
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={C.border}
            strokeWidth={strokeWidth} />
          
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeDasharray={`${circ}`}
            strokeDashoffset={offset}
            strokeLinecap="round" />
          
        </Svg>
        <Text style={[tot.secs, { color, fontSize: 10, fontWeight: "700" }]}>
          {secs}
        </Text>
      </View>
    </TouchableOpacity>);

}

const TotpCardStyles = () => StyleSheet.create({
  secs: {
    fontSize: 11,
    fontWeight: "700",
    zIndex: 1
  }
});

function NavBar({
  title,
  onBack,
  onEdit,
  onDelete,
  onShare






}: {title: string;onBack: () => void;onEdit: () => void;onDelete: () => void;onShare?: () => void;}) {
  const { t } = useLocale();
  const nb = useThemedStyles(() => NavBarStyles());
  return (
    <View style={nb.bar}>
      <TouchableOpacity
        style={nb.back}
        onPress={onBack}
        hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
        
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
          <IconChevronLeft size={22} />
          <Text style={nb.backText}>{t("detailScreen.back")}</Text>
        </View>
      </TouchableOpacity>
      <Text style={nb.title} numberOfLines={1}>
        {title}
      </Text>
      <View style={nb.actions}>
        {onShare &&
        <TouchableOpacity style={nb.actionBtn} onPress={onShare}>
            <IconShare size={20} />
          </TouchableOpacity>
        }
        <TouchableOpacity style={nb.actionBtn} onPress={onEdit}>
          <Text style={nb.actionText}>{t("detailScreen.edit")}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={nb.actionBtn} onPress={onDelete}>
          <Text style={[nb.actionText, { color: C.destructive }]}>
            {t("detailScreen.deleteShort")}
          </Text>
        </TouchableOpacity>
      </View>
    </View>);

}

const NavBarStyles = () => StyleSheet.create({
  bar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 4,
    paddingVertical: 8,
    minHeight: 48,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
    backgroundColor: C.surface,
    gap: 4,
    ...shadows.header
  },
  back: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexShrink: 0
  },
  backText: { color: C.accent, fontSize: 16, fontWeight: "600" },
  title: {
    flex: 1,
    fontSize: 16,
    fontWeight: "600",
    color: C.text,
    textAlign: "center",
    letterSpacing: -0.2
  },
  actions: { flexDirection: "row", gap: 4, flexShrink: 0 },
  actionBtn: { paddingHorizontal: 8, paddingVertical: 8 },
  actionText: { fontSize: 13, color: C.textMuted, fontWeight: "500" }
});

function PasswordHistorySection({
  history,
  onCopy,
  t




}: {history: {password: string;changedAt: number;}[];onCopy: (val: string) => void;t: (key: string) => string;}) {
  const [expanded, setExpanded] = useState(false);
  const [revealedSet, setRevealedSet] = useState<Set<number>>(new Set());
  const ph = useThemedStyles(() => PasswordHistorySectionStyles());

  const toggleReveal = (index: number) => {
    setRevealedSet((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);else
      next.add(index);
      return next;
    });
  };

  const formatDate = (ts: number) => {
    return new Date(ts).toLocaleDateString(undefined, {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    });
  };

  return (
    <View style={ph.container}>
      <TouchableOpacity
        style={ph.header}
        onPress={() => setExpanded(!expanded)}
        activeOpacity={0.7}>
        
        <Text style={ph.headerLabel}>
          {t("detailPane.passwordHistory")} ({history.length})
        </Text>
        <Text style={ph.chevron}>{expanded ? "^" : "v"}</Text>
      </TouchableOpacity>
      {expanded &&
      [...history].reverse().map((item, i) => {
        const isRevealed = revealedSet.has(i);
        return (
          <View key={i} style={ph.item}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text
                style={[ph.password, !isRevealed && { color: C.textMuted }]}
                numberOfLines={1}
                ellipsizeMode="middle">
                
                  {isRevealed ? item.password : "••••••••••••••••"}
                </Text>
                <Text style={ph.date}>{formatDate(item.changedAt)}</Text>
              </View>
              <TouchableOpacity
              style={ph.revealBtn}
              onPress={() => toggleReveal(i)}
              activeOpacity={0.7}>
              
                {isRevealed ? <EyeOff size={14} color={C.text} /> : <Eye size={14} color={C.text} />}
              </TouchableOpacity>
              <TouchableOpacity
              style={ph.copyBtn}
              onPress={() => onCopy(item.password)}
              activeOpacity={0.7}>
              
                <Text style={ph.copyText}>{t("common.copy")}</Text>
              </TouchableOpacity>
            </View>);

      })}
    </View>);

}

const PasswordHistorySectionStyles = () => StyleSheet.create({
  container: {
    marginBottom: 10,
    borderRadius: R.md,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.surface,
    overflow: "hidden"
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 14
  },
  headerLabel: {
    fontSize: 11,
    fontWeight: "600",
    color: C.textMuted,
    textTransform: "uppercase",
    letterSpacing: 0.6
  },
  chevron: {
    fontSize: 12,
    color: C.textMuted
  },
  item: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: C.border,
    gap: 8
  },
  password: {
    fontSize: 12,
    fontFamily: "monospace",
    color: C.text
  },
  date: {
    fontSize: 10,
    color: C.textMuted,
    marginTop: 2
  },
  copyBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: R.sm,
    borderWidth: 1,
    borderColor: C.border
  },
  copyText: {
    fontSize: 11,
    color: C.textMuted,
    fontWeight: "500"
  },
  revealBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: R.sm,
    borderWidth: 1,
    borderColor: C.border
  },
  revealText: {
    fontSize: 14
  }
});

export default function DetailScreen() {
  const s = useThemedStyles(() => DetailStyles());
  const fc = useThemedStyles(() => FieldCardStyles());
  const { t, locale } = useLocale();
  const vault = useVault();
  const navigation = useNavigation<NavigationProp<RootStackParamList>>();
  const {
    selectedEntry,
    setSelectedEntry,
    setSelectedEntryId,
    saveVault,
    deleteEntry
  } = vault;
  const { isPremium } = usePremium();
  const { isDemoMode } = useDemoMode();
  const [showPassword, setShowPassword] = useState(false);
  const [showNote, setShowNote] = useState(false);
  const [showCard, setShowCard] = useState(false);
  const [showCvv, setShowCvv] = useState(false);

  const entry = selectedEntry;

  const goBack = () => navigation.goBack();


  useEffect(() => {
    if (!entry) {
      navigation.goBack();
    }
  }, [entry, navigation]);

  if (!entry) {
    return null;
  }

  const folder = entry.folder || "identifiants";
  const title = isDemoMode ?
  folder === "cartes" ?
  "Demo Card" :
  folder === "notes" ?
  "Demo Note" :
  folder === "identites" ?
  "Demo User" :
  folder === "seeds" ?
  "Crypto Seed" :
  "Demo Login" :
  getEntryTitle(entry);
  const noName = t("detailScreen.noName");

  const isIdentity = (() => {
    if (folder === "identites") return true;
    const notes = entry.notes;
    if (!notes || typeof notes !== "string") return false;

    if (
    notes.includes('"firstName"') ||
    notes.includes('"lastName"') ||
    notes.includes('"firstname"') ||
    notes.includes('"lastname"'))

    return true;
    try {
      const d = JSON.parse(notes);
      if (typeof d !== "object" || d === null) return false;
      const keys = Object.keys(d).map((k) => k.toLowerCase());
      return keys.includes("firstname") || keys.includes("lastname");
    } catch {
      return false;
    }
  })();

  const copy = async (val: string) => {
    if (!val) return;
    hapticMedium();
    await copyWithAutoClear(val);
  };

  const handleDelete = () => {
    hapticHeavy();
    Alert.alert(
      t("detailScreen.delete"),
      t("detailScreen.deleteConfirm").replace("{title}", title),
      [
      { text: t("common.cancel"), style: "cancel" },
      {
        text: t("detailScreen.delete"),
        style: "destructive",
        onPress: () => {
          deleteEntry(entry);
          saveVault();
        }
      }]

    );
  };

  const handleCopyMenu = () => {
    if (!entry) return;

    const options: string[] = [t("common.cancel")];
    const actions: (() => void)[] = [() => {}];

    if (entry.url) {
      options.push(t("detailPane.copySite"));
      actions.push(() => copy(entry.url!));
    }
    if (entry.username) {
      options.push(t("detailPane.copyUsername"));
      actions.push(() => copy(entry.username!));
    }
    if (entry.password) {
      options.push(t("detailPane.copyPassword"));
      actions.push(() => copy(entry.password!));
    }
    if (entry.totpSecret?.trim() && isPremium) {
      options.push(t("detailPane.copyTotp"));
      actions.push(() => {
        const code = getTOTPCode(entry.totpSecret!, entry.totpAlgorithm as TOTPAlgorithm);
        copy(code);
      });
    }

    if (options.length === 1) return;

    if (Platform.OS === "ios") {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          options,
          cancelButtonIndex: 0,
          title: title
        },
        (buttonIndex) => {
          if (buttonIndex > 0) actions[buttonIndex]();
        }
      );
    } else {

      Alert.alert(
        title,
        "",
        options.map((opt, i) => ({
          text: opt,
          style: i === 0 ? "cancel" : "default",
          onPress: i === 0 ? undefined : actions[i]
        }))
      );
    }
  };

  const onEdit = () => {

    navigation.navigate("AddEntry", { mode: "edit" });
  };

  if (isIdentity) {
    let idRaw: Record<string, unknown> = {};
    try {
      if (entry.notes) idRaw = JSON.parse(entry.notes);
    } catch {}
    const id = idRaw as Record<string, string>;
    const get = (k: string) => {
      const lower = k.toLowerCase();
      const key = Object.keys(id).find((kk) => kk.toLowerCase() === lower);
      return key ? String(id[key] ?? "") : "";
    };
    const fullName =
    [get("firstName"), get("lastName")].filter(Boolean).join(" ") ||
    title ||
    noName;
    const rows: {label: string;key: string;copy?: boolean;}[] = [
    { label: t("detailScreen.civility"), key: "civility" },
    { label: t("detailScreen.firstName"), key: "firstName", copy: true },
    { label: t("detailScreen.lastName"), key: "lastName", copy: true },
    { label: t("detailScreen.email"), key: "email", copy: true },
    { label: t("detailScreen.phone"), key: "phone", copy: true },
    { label: t("detailScreen.birthDate"), key: "birthDate" },
    { label: t("detailScreen.address"), key: "address" },
    { label: t("detailScreen.postalCode"), key: "postalCode" },
    { label: t("detailScreen.city"), key: "city" },
    { label: t("detailScreen.country"), key: "country" }];


    return (
      <SafeAreaView style={s.container} edges={["top", "left", "right"]}>
        <NavBar
          title={fullName}
          onBack={goBack}
          onEdit={onEdit}
          onDelete={handleDelete} />
        
        <FadeInView key={entry.id} style={{ flex: 1 }} translateY={10}>
          <ScrollView style={s.scroll} contentContainerStyle={s.content}>
            <View style={s.idBadge}>
              <IconIdCard size={32} color={C.textMuted} />
              <Text style={s.idBadgeName}>{fullName}</Text>
            </View>
            {rows.map(({ label, key, copy: canCopy }) => {
              const val = get(key);
              if (!val) return null;
              return (
                <FieldCard
                  key={key}
                  label={label}
                  value={val}
                  onCopy={canCopy ? () => copy(val) : undefined} />);


            })}
          </ScrollView>
        </FadeInView>
      </SafeAreaView>);

  }

  if (folder === "api") {
    const daysLeft = apiKeyDaysLeft(entry);
    const expiresLabel =
      daysLeft !== null && typeof entry.passwordChangedAt === "number" &&
      typeof entry.passwordMaxAgeDays === "number"
        ? new Date(
            entry.passwordChangedAt + entry.passwordMaxAgeDays * 24 * 60 * 60 * 1000
          ).toLocaleDateString(locale === "fr" ? "fr-FR" : "en-US")
        : "";
    return (
      <SafeAreaView style={s.container} edges={["top", "left", "right"]}>
        <NavBar
          title={title}
          onBack={goBack}
          onEdit={() => navigation.navigate("AddApiKey")}
          onDelete={handleDelete} />

        <FadeInView key={entry.id} style={{ flex: 1 }} translateY={10}>
          <ScrollView style={s.scroll} contentContainerStyle={s.content}>
            <FieldCard
              label={t("apiEntry.key")}
              value={entry.password || ""}
              masked={!showPassword}
              onToggle={() => setShowPassword((previous) => !previous)}
              onCopy={() => copy(entry.password || "")}
              mono />
            {entry.url ?
            <FieldCard
              label={t("apiEntry.serviceUrl")}
              value={entry.url}
              onCopy={() => copy(entry.url)} /> :
            null}
            {entry.notes ?
            <FieldCard label={t("apiEntry.note")} value={entry.notes} /> :
            null}
            {expiresLabel ?
            <FieldCard label={t("addEntryScreen.expiry")} value={expiresLabel} dim /> :
            null}
          </ScrollView>
        </FadeInView>
      </SafeAreaView>);

  }

  if (folder === "cartes") {
    const masked = maskCardNumber(entry.password || "");
    const brand = getCardBrand(entry.password || "");
    const brandLabel = brand ?
    CARD_BRAND_LABELS[brand] :
    t("detailScreen.card");
    let notesData: {expiry?: string;cvv?: string;cardholderName?: string;} =
    {};
    try {
      notesData = entry.notes ? JSON.parse(entry.notes) : {};
    } catch {}
    return (
      <SafeAreaView style={s.container} edges={["top", "left", "right"]}>
        <NavBar
          title={title}
          onBack={goBack}
          onEdit={onEdit}
          onDelete={handleDelete}
          onShare={() => (navigation as any).navigate("ShareScreen", { entry })} />
        
        <FadeInView key={entry.id} style={{ flex: 1 }} translateY={10}>
          <ScrollView style={s.scroll} contentContainerStyle={s.content}>
            {}
            {brand &&
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
                marginBottom: 12,
                padding: 14,
                backgroundColor: C.surface,
                borderRadius: R.md,
                borderWidth: 1,
                borderColor: C.border
              }}>
              
                <CardBrandLogo brand={brand} size={36} />
                <View>
                  <Text
                  style={{ fontSize: 16, fontWeight: "700", color: C.text }}>
                  
                    {brandLabel}
                  </Text>
                  <Text
                  style={{
                    fontSize: 12,
                    color: C.textMuted,
                    fontFamily: "monospace",
                    letterSpacing: 1
                  }}>
                  
                    {masked}
                  </Text>
                </View>
              </View>
            }
            <FieldCard
              label={t("detailScreen.cardNumber")}
              value={showCard ? formatCardNumber(entry.password || "") : masked}
              mono={showCard}
              masked={!showCard}
              customMask
              onToggle={() => setShowCard((v) => !v)}
              onCopy={() => copy(entry.password || "")} />
            

            {notesData.expiry &&
            <FieldCard
              label={t("detailScreen.expiration")}
              value={notesData.expiry}
              onCopy={() => copy(notesData.expiry!)} />

            }
            {notesData.cardholderName &&
            <FieldCard
              label={t("detailScreen.cardholder")}
              value={notesData.cardholderName}
              onCopy={() => copy(notesData.cardholderName!)} />

            }
            {notesData.cvv &&
            <FieldCard
              label="CVV"
              value={notesData.cvv}
              masked={!showCvv}
              onToggle={() => setShowCvv((v) => !v)}
              onCopy={() => copy(notesData.cvv!)} />

            }
          </ScrollView>
        </FadeInView>
      </SafeAreaView>);

  }

  if (folder === "seeds") {
    const seed = parseSeedNotes(entry.notes);
    const titleSeed = isDemoMode ?
    "Crypto Seed" :
    seed.walletName || t("seed.cryptoSeedTitle");
    return (
      <SafeAreaView style={s.container} edges={["top", "left", "right"]}>
        <NavBar
          title={titleSeed}
          onBack={goBack}
          onEdit={onEdit}
          onDelete={handleDelete} />
        
        <FadeInView key={entry.id} style={{ flex: 1 }} translateY={10}>
          <ScrollView style={s.scroll} contentContainerStyle={s.content}>
            {seed.appPassword ?
            <FieldCard
              label={t("vault.password")}
              value={seed.appPassword}
              masked={!showPassword}
              mono
              onToggle={() => setShowPassword((v) => !v)}
              onCopy={() => copy(seed.appPassword!)} /> :

            null}
            {entry.password != null && entry.password !== "" ?
            <FieldCard
              label={t("seed.bip39Phrase")}
              value={entry.password}
              masked={!showPassword}
              mono
              onToggle={() => setShowPassword((v) => !v)}
              onCopy={() => copy(entry.password!)} /> :

            null}
          </ScrollView>
        </FadeInView>
      </SafeAreaView>);

  }

  if (folder === "notes") {
    const content = entry.notes || "";
    return (
      <SafeAreaView style={s.container} edges={["top", "left", "right"]}>
        <NavBar
          title={title}
          onBack={goBack}
          onEdit={onEdit}
          onDelete={handleDelete}
          onShare={() => (navigation as any).navigate("ShareScreen", { entry })} />
        
        <FadeInView key={entry.id} style={{ flex: 1 }} translateY={10}>
          <ScrollView style={s.scroll} contentContainerStyle={s.content}>
            <FieldCard
              label={t("detailScreen.content")}
              value={content}
              masked={entry.notesMasked && !showNote}
              onToggle={
              entry.notesMasked ? () => setShowNote((v) => !v) : undefined
              }
              onCopy={() => copy(content)} />
            
          </ScrollView>
        </FadeInView>
      </SafeAreaView>);

  }

  return (
    <SafeAreaView style={s.container} edges={["top", "left", "right"]}>
      <NavBar
        title={title}
        onBack={goBack}
        onEdit={onEdit}
        onDelete={handleDelete}
        onShare={() => (navigation as any).navigate("ShareScreen", { entry })} />
      
      <FadeInView key={entry.id} style={{ flex: 1 }} translateY={10}>
        <ScrollView style={s.scroll} contentContainerStyle={s.content}>
          {entry.customGroup ?
          <FieldCard
            label={t("listPane.customGroup")}
            value={entry.customGroup} /> :

          null}
          {entry.url ?
          <FieldCard
            label={t("detailScreen.site")}
            value={entry.url}
            onCopy={() => copy(entry.url!)} /> :

          null}
          {entry.username ?
          <FieldCard
            label={t("detailScreen.username")}
            value={entry.username}
            onCopy={() => copy(entry.username!)} /> :

          null}
          {entry.password != null && entry.password !== "" ?
          <FieldCard
            label={t("common.password")}
            value={entry.password}
            masked={!showPassword}
            colored={showPassword}
            mono
            onToggle={() => setShowPassword((v) => !v)}
            onCopy={() => copy(entry.password!)} /> :

          null}
          {}
          {entry.passwordHistory && entry.passwordHistory.length > 0 &&
          <PasswordHistorySection
            history={entry.passwordHistory}
            onCopy={copy}
            t={t} />

          }
          {entry.totpSecret?.trim() ?
          isPremium ?
          <TotpCard
            secret={entry.totpSecret}
            algorithm={entry.totpAlgorithm} /> :


          <View style={[fc.card, { padding: 16 }]}>
                <Text style={[fc.label, { marginBottom: 8 }]}>
                  {t("vault.totp")}
                </Text>
                <Text style={[fc.value, fc.valueDim, { marginBottom: 12 }]}>
                  {t("detailScreen.premiumRequired")}
                </Text>
                <TouchableOpacity
              style={{
                alignSelf: "flex-start",
                paddingVertical: 8,
                paddingHorizontal: 14,
                backgroundColor: C.accent,
                borderRadius: R.sm
              }}
              onPress={() => {

                navigation.navigate("Premium");
              }}>
              
                  <Text
                style={{ color: "#fff", fontWeight: "600", fontSize: 14 }}>
                
                    {t("detailScreen.subscribe")}
                  </Text>
                </TouchableOpacity>
              </View> :

          null}
          {entry.notes && folder !== "cartes" && folder !== "identites" ?
          <FieldCard
            label={t("vault.notes")}
            value={isDemoMode ? DEMO_NOTES : entry.notes} /> :

          null}
        </ScrollView>
      </FadeInView>
    </SafeAreaView>);

}

const DetailStyles = () => StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg, paddingBottom: 0 },
  scroll: { flex: 1 },
  content: { padding: 16, paddingBottom: 40 },

  idBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: R.md,
    padding: 16,
    marginBottom: 16
  },
  idBadgeName: {
    fontSize: 18,
    fontWeight: "600",
    color: C.text,
    letterSpacing: -0.2,
    flex: 1
  }
});