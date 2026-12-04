import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { View, Text, TouchableOpacity, StyleSheet, Switch, ScrollView, Alert } from "react-native";
import { Check, Eye, EyeOff } from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import Slider from "@react-native-community/slider";
import { generatePassword, generatePassphrase } from "../lib/password";
import { addToGeneratedHistory, getGeneratedHistory, clearGeneratedHistory, type GeneratedPasswordItem } from "../lib/generatedPasswordHistory";
import { copyWithAutoClear } from "../lib/secureClipboard";
import { useLocale } from "../context/LocaleContext";
import { C, R, shadows, useThemedStyles } from "../theme";
import { PwnedPasswordHint } from "../components/PwnedPasswordHint";
import { IconChevronLeft } from "../components/Icons";
import { useSecureScreen } from "../hooks/useSecureScreen";

function ColoredPassword({ text, fontSize = 15 }: {text: string;fontSize?: number;}) {
  return (
    <Text style={{ fontFamily: "monospace", fontSize, flexShrink: 1, flexWrap: "wrap" }}>
      {text.split("").map((ch, i) => {
        let color: string = C.text;
        if (/[0-9]/.test(ch)) color = C.success;else
        if (/[^a-zA-Z0-9]/.test(ch)) color = C.warning;
        return (
          <Text key={i} style={{ color }}>{ch}</Text>);

      })}
    </Text>);

}

export default function GeneratorScreen() {
  const s = useThemedStyles(() => GeneratorStyles());
  const { t } = useLocale();
  useSecureScreen();
  const navigation = useNavigation();
  const [length, setLength] = useState(20);
  const [upper, setUpper] = useState(true);
  const [lower, setLower] = useState(true);
  const [numbers, setNumbers] = useState(true);
  const [symbols, setSymbols] = useState(true);
  const [password, setPassword] = useState("");
  const [copied, setCopied] = useState(false);
  const [history, setHistory] = useState<GeneratedPasswordItem[]>([]);
  const [historyCopied, setHistoryCopied] = useState<number | null>(null);
  const [mode, setMode] = useState<"password" | "passphrase">("password");
  const [wordCount, setWordCount] = useState(5);
  const [separator, setSeparator] = useState("-");
  const [capitalize, setCapitalize] = useState(false);


  const mountedRef = useRef(false);

  useEffect(() => {
    getGeneratedHistory().then(setHistory);
  }, []);

  const loadHistory = () => getGeneratedHistory().then(setHistory);

  const formatHistoryDate = (ts: number) => {
    const d = new Date(ts);
    const now = new Date();
    const diff = now.getTime() - d.getTime();
    if (diff < 60000) return t("generator.justNow");
    if (diff < 3600000) return t("generator.minutesAgo").replace("{n}", String(Math.floor(diff / 60000)));
    if (diff < 86400000) return t("generator.hoursAgo").replace("{n}", String(Math.floor(diff / 3600000)));
    return d.toLocaleDateString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  };


  const generateLive = useCallback(() => {
    if (mode === "passphrase") {
      const pw = generatePassphrase({ wordCount, separator, capitalize });
      setPassword(pw);
    } else {
      const pwd = generatePassword({ length, upper, lower, numbers, symbols });
      setPassword(pwd);
    }
    setCopied(false);
  }, [mode, length, upper, lower, numbers, symbols, wordCount, separator, capitalize]);


  const generate = useCallback(async () => {
    let pwd: string;
    if (mode === "passphrase") {
      pwd = generatePassphrase({ wordCount, separator, capitalize });
    } else {
      pwd = generatePassword({ length, upper, lower, numbers, symbols });
    }
    setPassword(pwd);
    setCopied(false);
    await addToGeneratedHistory(pwd, mode === "passphrase" ? wordCount : length);
    loadHistory();
  }, [mode, length, upper, lower, numbers, symbols, wordCount, separator, capitalize]);


  useEffect(() => {
    generateLive();

  }, []);


  useEffect(() => {
    if (!mountedRef.current) {
      mountedRef.current = true;
      return;
    }
    generateLive();
  }, [generateLive]);

  const copy = async () => {
    if (!password) return;
    await copyWithAutoClear(password);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };


  const strength = useMemo(() => {
    if (mode === "passphrase") {
      const bits = wordCount * 12.9;
      if (bits >= 77) return { label: t("generator.strong"), color: "#34d399" };
      if (bits >= 52) return { label: t("generator.medium"), color: "#fbbf24" };
      return { label: t("generator.weak"), color: "#ef4444" };
    }
    if (length >= 24 && symbols && numbers) return { label: t("generator.strong"), color: "#34d399" };
    if (length >= 16) return { label: t("generator.medium"), color: "#fbbf24" };
    return { label: t("generator.weak"), color: "#ef4444" };
  }, [mode, length, symbols, numbers, wordCount, t]);

  return (
    <SafeAreaView style={s.safeArea} edges={["top", "left", "right"]}>
      {}
      <View style={s.header}>
        <TouchableOpacity
          style={s.backBtn}
          onPress={() => navigation.goBack()}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          activeOpacity={0.7}>
          
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <IconChevronLeft size={22} color={C.accent} />
            <Text style={s.backText}>{t("common.back")}</Text>
          </View>
        </TouchableOpacity>
        <Text style={s.headerTitle}>{t("generator.title")}</Text>
      </View>

      <ScrollView style={s.container} contentContainerStyle={s.content}>
      {}
      <View style={s.passwordCard}>
        <ColoredPassword text={password || "…"} fontSize={password.length > 24 ? 13 : 15} />
        <View style={s.passwordActions}>
          <TouchableOpacity style={s.copyBtn} onPress={copy} activeOpacity={0.7}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              {copied ? <Check size={13} color={C.success} /> : null}
              <Text style={s.copyBtnText}>{copied ? t("common.copied") : t("common.copy")}</Text>
            </View>
          </TouchableOpacity>
          <TouchableOpacity style={s.regenerateBtn} onPress={generate} activeOpacity={0.7}>
            <Text style={s.regenerateBtnText}>↻</Text>
          </TouchableOpacity>
        </View>
        {password ? <PwnedPasswordHint password={password} /> : null}
      </View>

      {}
      <View style={s.strengthBar}>
        <View style={[s.strengthFill, { width: `${Math.min(100, length / 32 * 100)}%`, backgroundColor: strength.color }]} />
      </View>
      <Text style={[s.strengthLabel, { color: strength.color }]}>{strength.label}</Text>

      {}
      <View style={s.section}>
        <View style={{ flexDirection: "row", gap: 8, marginBottom: 12 }}>
          <TouchableOpacity
              style={[s.lengthChip, mode === "password" && s.lengthChipActive, { flex: 1, paddingVertical: 10 }]}
              onPress={() => setMode("password")}
              activeOpacity={0.7}>
            <Text style={[s.lengthChipText, mode === "password" && s.lengthChipTextActive, { textAlign: "center" }]}>{t("generator.passwordMode")}</Text>
          </TouchableOpacity>
          <TouchableOpacity
              style={[s.lengthChip, mode === "passphrase" && s.lengthChipActive, { flex: 1, paddingVertical: 10 }]}
              onPress={() => setMode("passphrase")}
              activeOpacity={0.7}>
            <Text style={[s.lengthChipText, mode === "passphrase" && s.lengthChipTextActive, { textAlign: "center" }]}>{t("generator.passphraseMode")}</Text>
          </TouchableOpacity>
        </View>
      </View>

      {}
      {mode === "password" &&
        <>
      {}
      <View style={s.section}>
        <View style={s.sectionHeader}>
          <Text style={s.label}>{t("generator.length")}</Text>
          <View style={s.lengthBadge}>
            <Text style={s.lengthBadgeText}>{length}</Text>
          </View>
        </View>

        {}
        <Slider
              style={s.slider}
              minimumValue={8}
              maximumValue={64}
              step={1}
              value={length}
              onValueChange={(v) => setLength(Math.round(v))}
              minimumTrackTintColor={C.accent}
              maximumTrackTintColor={C.border}
              thumbTintColor={C.accent} />
            
        <View style={s.sliderLabels}>
          <Text style={s.sliderLabel}>8</Text>
          <Text style={s.sliderLabel}>64</Text>
        </View>

        {}
        <View style={s.lengthChips}>
          {[12, 16, 20, 24, 32, 48].map((v) =>
              <TouchableOpacity
                key={v}
                style={[s.lengthChip, length === v && s.lengthChipActive]}
                onPress={() => setLength(v)}
                activeOpacity={0.7}>
                
              <Text style={[s.lengthChipText, length === v && s.lengthChipTextActive]}>{v}</Text>
            </TouchableOpacity>
              )}
        </View>
      </View>

      {}
      <View style={s.section}>
        <Text style={s.label}>{t("generator.options")}</Text>
        <View style={s.optionsCard}>
          <OptionRow label={t("generator.uppercase")} hint="A-Z" value={upper} onValueChange={setUpper} />
          <OptionRow label={t("generator.lowercase")} hint="a-z" value={lower} onValueChange={setLower} />
          <OptionRow label={t("generator.numbers")} hint="0-9" value={numbers} onValueChange={setNumbers} color={C.accent} />
          <OptionRow label={t("generator.symbols")} hint="!@#$" value={symbols} onValueChange={setSymbols} color={C.accent} last />
        </View>
      </View>
      </>
        }

      {}
      {mode === "passphrase" &&
        <>
      <View style={s.section}>
        <View style={s.sectionHeader}>
          <Text style={s.label}>{t("generator.wordCount")}</Text>
          <View style={s.lengthBadge}>
            <Text style={s.lengthBadgeText}>{wordCount}</Text>
          </View>
        </View>
        <Slider
              style={s.slider}
              minimumValue={3}
              maximumValue={10}
              step={1}
              value={wordCount}
              onValueChange={(v) => setWordCount(Math.round(v))}
              minimumTrackTintColor={C.accent}
              maximumTrackTintColor={C.border}
              thumbTintColor={C.accent} />
            
        <View style={s.sliderLabels}>
          <Text style={s.sliderLabel}>3</Text>
          <Text style={s.sliderLabel}>10</Text>
        </View>
        <View style={s.lengthChips}>
          {[4, 5, 6, 7, 8].map((v) =>
              <TouchableOpacity
                key={v}
                style={[s.lengthChip, wordCount === v && s.lengthChipActive]}
                onPress={() => setWordCount(v)}
                activeOpacity={0.7}>
                
              <Text style={[s.lengthChipText, wordCount === v && s.lengthChipTextActive]}>{v}</Text>
            </TouchableOpacity>
              )}
        </View>
      </View>
      <View style={s.section}>
        <Text style={s.label}>{t("generator.separator")}</Text>
        <View style={[s.lengthChips, { marginTop: 6 }]}>
          {["-", ".", "_", " "].map((sep) =>
              <TouchableOpacity
                key={sep}
                style={[s.lengthChip, separator === sep && s.lengthChipActive, { paddingHorizontal: 18 }]}
                onPress={() => setSeparator(sep)}
                activeOpacity={0.7}>
                
              <Text style={[s.lengthChipText, separator === sep && s.lengthChipTextActive, { fontFamily: "monospace" }]}>
                {sep === " " ? "space" : sep}
              </Text>
            </TouchableOpacity>
              )}
        </View>
      </View>
      <View style={s.section}>
        <View style={s.optionsCard}>
          <OptionRow label={t("generator.capitalize")} value={capitalize} onValueChange={setCapitalize} last />
        </View>
      </View>
      </>
        }

      {}
      <View style={s.section}>
        <View style={s.historyHeader}>
          <Text style={s.label}>{t("generator.history")}</Text>
          {history.length > 0 &&
            <TouchableOpacity
              onPress={() => {
                Alert.alert(t("generator.clearHistory"), t("generator.clearHistoryConfirm"), [
                { text: t("common.cancel"), style: "cancel" },
                { text: t("common.clear"), onPress: () => clearGeneratedHistory().then(loadHistory), style: "destructive" }]
                );
              }}
              activeOpacity={0.7}>
              <Text style={s.clearLink}>{t("generator.clearHistory")}</Text>
            </TouchableOpacity>
            }
        </View>
        {history.length === 0 ?
          <Text style={s.historyEmpty}>{t("generator.noHistory")}</Text> :

          <ScrollView style={s.historyList} nestedScrollEnabled showsVerticalScrollIndicator={false}>
            {history.map((item, i) =>
            <GeneratorHistoryItem key={i} item={item} index={i} formatDate={formatHistoryDate} historyCopied={historyCopied} setHistoryCopied={setHistoryCopied} />
            )}
          </ScrollView>
          }
      </View>
      </ScrollView>
    </SafeAreaView>);

}

function GeneratorHistoryItem({ item, index, formatDate, historyCopied, setHistoryCopied


}: {item: GeneratedPasswordItem;index: number;formatDate: (ts: number) => string;historyCopied: number | null;setHistoryCopied: (v: number | null) => void;}) {
  const s = useThemedStyles(() => GeneratorStyles());
  const { t } = useLocale();
  const [revealed, setRevealed] = useState(false);
  return (
    <View style={s.historyItem}>
      <View style={{ flex: 1, minWidth: 0 }}>
        {revealed ?
        <ColoredPassword text={item.password} fontSize={11} /> :

        <Text style={{ fontFamily: "monospace", fontSize: 11, color: C.textMuted }}>••••••••••••••••</Text>
        }
      </View>
      <Text style={s.historyMeta}>
        {formatDate(item.createdAt)}
        {item.length ? ` · ${item.length}` : ""}
      </Text>
      <TouchableOpacity
        style={s.historyRevealBtn}
        onPress={() => setRevealed(!revealed)}
        activeOpacity={0.7}>
        
        {revealed ? <EyeOff size={14} color={C.text} /> : <Eye size={14} color={C.text} />}
      </TouchableOpacity>
      <TouchableOpacity
        style={s.historyCopyBtn}
        onPress={async () => {
          await copyWithAutoClear(item.password);
          setHistoryCopied(index);
          setTimeout(() => setHistoryCopied(null), 1500);
        }}
        activeOpacity={0.7}>
        
        <Text style={s.copyBtnText}>{historyCopied === index ? t("common.copied") : t("common.copy")}</Text>
      </TouchableOpacity>
    </View>);

}

function OptionRow({ label, hint, value, onValueChange, color, last

}: {label: string;hint?: string;value: boolean;onValueChange: (v: boolean) => void;color?: string;last?: boolean;}) {
  const s = useThemedStyles(() => GeneratorStyles());
  return (
    <View style={[s.optionRow, last && { borderBottomWidth: 0 }]}>
      <View style={{ flex: 1 }}>
        <Text style={s.optionLabel}>{label}</Text>
        {hint && <Text style={[s.optionHint, color ? { color } : undefined]}>{hint}</Text>}
      </View>
      <Switch value={value} onValueChange={onValueChange} trackColor={{ false: C.border, true: C.accent }} thumbColor="#fff" />
    </View>);

}

const GeneratorStyles = () => StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: C.bg },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
    backgroundColor: C.surface,
    ...shadows.header
  },
  backBtn: { minWidth: 44, minHeight: 44, justifyContent: "center", paddingHorizontal: 12 },
  backText: { color: C.accent, fontSize: 17, fontWeight: "600" },
  headerTitle: { fontSize: 17, fontWeight: "600", color: C.text, flex: 1, textAlign: "center", marginRight: 70 },
  container: { flex: 1 },
  content: { padding: 16, paddingBottom: 32 },
  passwordCard: {
    backgroundColor: C.surface,
    borderRadius: R.lg,
    borderWidth: 1,
    borderColor: C.border,
    padding: 16,
    marginBottom: 8,
    ...shadows.card
  },
  passwordActions: {
    flexDirection: "row",
    gap: 8,
    marginTop: 12
  },
  copyBtn: {
    flex: 1,
    paddingVertical: 10,
    backgroundColor: C.accent,
    borderRadius: R.sm,
    alignItems: "center",
    ...shadows.primaryBtn
  },
  copyBtnText: { fontSize: 13, fontWeight: "600", color: "#fff" },
  regenerateBtn: {
    width: 44,
    height: 44,
    borderRadius: R.sm,
    backgroundColor: C.surfaceHover,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: "center",
    justifyContent: "center"
  },
  regenerateBtnText: { fontSize: 20, color: C.text },
  strengthBar: {
    height: 3,
    backgroundColor: C.border,
    borderRadius: 2,
    overflow: "hidden",
    marginBottom: 4
  },
  strengthFill: {
    height: "100%",
    borderRadius: 2
  },
  strengthLabel: {
    fontSize: 11,
    fontWeight: "600",
    marginBottom: 16
  },
  section: { marginBottom: 20 },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 4
  },
  label: { fontSize: 13, fontWeight: "600", color: C.textMuted, textTransform: "uppercase", letterSpacing: 0.5 },
  lengthBadge: {
    backgroundColor: C.accentSoft,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: R.pill
  },
  lengthBadgeText: { fontSize: 14, fontWeight: "700", color: C.accent },
  slider: {
    width: "100%",
    height: 40,
    marginVertical: 4
  },
  lengthChips: {
    flexDirection: "row",
    gap: 8,
    marginTop: 4,
    marginBottom: 4,
    flexWrap: "wrap"
  },
  lengthChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: R.sm,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.surface
  },
  lengthChipActive: {
    borderColor: C.accent,
    backgroundColor: C.accentSoft
  },
  lengthChipText: {
    fontSize: 14,
    fontWeight: "500",
    color: C.textMuted
  },
  lengthChipTextActive: {
    color: C.accent,
    fontWeight: "700"
  },
  sliderLabels: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 2,
    marginTop: -4,
    marginBottom: 8
  },
  sliderLabel: { fontSize: 10, color: C.textMuted },
  optionsCard: {
    backgroundColor: C.surface,
    borderRadius: R.lg,
    borderWidth: 1,
    borderColor: C.border,
    overflow: "hidden"
  },
  optionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: C.border
  },
  optionLabel: { fontSize: 15, color: C.text },
  optionHint: { fontSize: 11, color: C.textMuted, marginTop: 1 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  hint: { fontSize: 14, color: C.textMuted },
  button: {
    backgroundColor: C.accent,
    borderRadius: R.md,
    paddingVertical: 14,
    alignItems: "center",
    marginTop: 8,
    marginBottom: 16,
    ...shadows.primaryBtn
  },
  buttonText: { color: "#fff", fontSize: 16, fontWeight: "600" },
  historyHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 8 },
  clearLink: { fontSize: 12, color: C.accent },
  historyEmpty: { fontSize: 13, color: C.textMuted },
  historyList: { maxHeight: 220 },
  historyItem: {
    flexDirection: "row",
    alignItems: "center",
    padding: 10,
    marginBottom: 6,
    backgroundColor: C.surface,
    borderRadius: R.sm,
    borderWidth: 1,
    borderColor: C.border,
    gap: 8
  },
  historyCopyBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: C.surfaceHover,
    borderRadius: R.sm
  },
  historyRevealBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: R.sm,
    borderWidth: 1,
    borderColor: C.border
  },
  historyPw: { flex: 1, fontSize: 12, fontFamily: "monospace", color: C.text },
  historyMeta: { fontSize: 9, color: C.textMuted }
});