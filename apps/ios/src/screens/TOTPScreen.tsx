import React, { useState, useEffect, useMemo } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView } from
"react-native";
import { useVault } from "../context/VaultContext";
import { usePremium } from "../context/PremiumContext";
import { useLocale } from "../context/LocaleContext";
import { useDemoMode } from "../context/DemoContext";
import {
  getTOTPCode,
  getTOTPRemainingSeconds,
  type VaultEntry } from
"@vaultkeepr/core";
import { getEntryTitle, getDisplaySiteName } from "../lib/entryLabel";
import { copyWithAutoClear } from "../lib/secureClipboard";
import { Star } from "lucide-react-native";
import { getTotpPinnedIds, setTotpPinnedIds } from "../lib/totpPins";
import { C, R, useThemedStyles } from "../theme";
import { IconLock, IconCrown } from "../components/Icons";
import { useSecureScreen } from "../hooks/useSecureScreen";

export default function TOTPScreen() {
  const s = useThemedStyles(() => TOTPStyles());
  useSecureScreen();
  const { t } = useLocale();
  const { vault, setViewState } = useVault();
  const { isPremium } = usePremium();
  const { isDemoMode, demoEntries } = useDemoMode();
  const [secs, setSecs] = useState(30);
  const [pct, setPct] = useState(1);

  const totpEntries = isDemoMode ?
  demoEntries.filter((e) => e.totpSecret?.trim()) :
  (vault?.entries ?? []).filter((e) => e.totpSecret?.trim());

  const [pinnedIds, setPinnedIds] = useState<string[]>([]);
  useEffect(() => {
    getTotpPinnedIds().then(setPinnedIds).catch(() => {});
  }, []);

  const togglePin = React.useCallback((id: string) => {
    setPinnedIds((prev) => {
      const next = prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id];
      void setTotpPinnedIds(next);
      return next;
    });
  }, []);

  const sortedTotpEntries = useMemo(() => {
    const byTitle = (a: VaultEntry, b: VaultEntry) => getEntryTitle(a).localeCompare(getEntryTitle(b));
    const pinned = totpEntries.filter((e) => pinnedIds.includes(e.id)).sort(byTitle);
    const rest = totpEntries.filter((e) => !pinnedIds.includes(e.id)).sort(byTitle);
    return [...pinned, ...rest];
  }, [totpEntries, pinnedIds]);

  useEffect(() => {
    const refresh = () => {
      const now = Date.now();
      const msRemaining = 30000 - now % 30000;
      setPct(msRemaining / 30000);
      setSecs(Math.ceil(msRemaining / 1000));
    };
    refresh();
    const t = setInterval(refresh, 100);
    return () => clearInterval(t);
  }, []);

  if (!isPremium) {
    return (
      <View style={s.locked}>
        <View style={s.lockedIcon}>
          <IconLock size={48} color={C.textMuted} />
        </View>
        <Text style={s.lockedTitle}>{t("totp.title")}</Text>
        <Text style={s.lockedText}>{t("totp.lockedText")}</Text>
        <TouchableOpacity
          style={s.lockedBtn}
          onPress={() => setViewState("premium")}
          activeOpacity={0.8}>
          
          <IconCrown size={20} color="#fff" />
          <Text style={s.lockedBtnText}>{t("totp.viewPremium")}</Text>
        </TouchableOpacity>
      </View>);

  }

  if (totpEntries.length === 0) {
    return (
      <View style={s.empty}>
        <Text style={s.emptyText}>{t("totp.noCodes")}</Text>
        <Text style={s.emptyHint}>{t("totp.addHint")}</Text>
      </View>);

  }

  return (
    <ScrollView style={s.container} contentContainerStyle={s.content}>
      {sortedTotpEntries.map((entry) =>
      <TOTPRow
        key={entry.id}
        entry={entry}
        secs={secs}
        pct={pct}
        isDemoMode={isDemoMode}
        isPinned={!isDemoMode && pinnedIds.includes(entry.id)}
        onTogglePin={isDemoMode ? undefined : () => togglePin(entry.id)} />

      )}
    </ScrollView>);

}

function TOTPRow({
  entry,
  secs,
  pct,
  isDemoMode,
  isPinned,
  onTogglePin





}: {entry: VaultEntry;secs: number;pct: number;isDemoMode?: boolean;isPinned?: boolean;onTogglePin?: () => void;}) {
  const s = useThemedStyles(() => TOTPStyles());
  const { t } = useLocale();
  const secret = entry.totpSecret?.trim() ?? "";
  const code = secret ?
  getTOTPCode(secret, entry.totpAlgorithm as any) :
  "------";
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    await copyWithAutoClear(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };


  const sub = isDemoMode ?
  "DemoUser" :
  [
  entry.username?.trim() || null,
  entry.url?.trim() ? getDisplaySiteName(entry.url) : null].

  filter(Boolean).
  join(" · ");


  const isUrgent = secs <= 5;


  const codeFormatted =
  code.length === 6 ? `${code.slice(0, 3)} ${code.slice(3)}` : code;

  return (
    <View style={s.row}>
      {}
      <View
        style={[
        s.progressBar,
        {
          backgroundColor: isUrgent ? C.destructive : C.accent,
          width: `${pct * 100}%` as any
        }]
        } />
      

      <View style={s.rowInner}>
        {}
        <View style={s.rowLeft}>
          <Text style={s.rowTitle} numberOfLines={1}>
            {isDemoMode ? "Demo Login" : getEntryTitle(entry)}
          </Text>
          {sub ?
          <Text style={s.rowSub} numberOfLines={1}>
              {sub}
            </Text> :
          null}
          <View style={s.rowCode}>
            <Text style={[s.code, isUrgent && s.codeUrgent]}>
              {codeFormatted}
            </Text>
            <Text style={[s.secs, isUrgent && s.secsUrgent]}>{secs}s</Text>
          </View>
        </View>

        {}
        {onTogglePin &&
        <TouchableOpacity
          onPress={onTogglePin}
          style={s.pinBtn}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          activeOpacity={0.7}>

          <Star size={16} color="#f59e0b" fill={isPinned ? "#f59e0b" : "none"} />
        </TouchableOpacity>
        }

        {}
        <TouchableOpacity
          style={[s.copyBtn, copied && s.copyBtnDone]}
          onPress={copy}
          activeOpacity={0.7}>
          
          <Text style={[s.copyBtnText, copied && s.copyBtnTextDone]}>
            {copied ? t("common.copied") : t("common.copy")}
          </Text>
        </TouchableOpacity>
      </View>
    </View>);

}

const TOTPStyles = () => StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 12, paddingBottom: 32 },
  locked: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 32
  },
  lockedIcon: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: C.surfaceHover,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16
  },
  lockedTitle: {
    fontSize: 18,
    fontWeight: "600",
    color: C.text,
    marginBottom: 8
  },
  lockedText: {
    fontSize: 14,
    color: C.textMuted,
    textAlign: "center",
    marginBottom: 24
  },
  lockedBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: C.accent,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: R.md
  },
  lockedBtnText: { color: "#fff", fontSize: 15, fontWeight: "600" },
  empty: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24
  },
  emptyText: { fontSize: 16, color: C.textMuted, marginBottom: 8 },
  emptyHint: { fontSize: 13, color: C.textMuted, textAlign: "center" },
  row: {
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: R.sm,
    marginBottom: 8,
    overflow: "hidden"
  },
  progressBar: {
    height: 2,
    borderRadius: 1
  },
  rowInner: {
    flexDirection: "row",
    alignItems: "center",
    padding: 12
  },
  rowLeft: { flex: 1, minWidth: 0 },
  rowTitle: { fontSize: 14, fontWeight: "600", color: C.text },
  rowSub: { fontSize: 11, color: C.textMuted, marginTop: 1 },
  rowCode: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 8,
    marginTop: 6
  },
  code: {
    fontSize: 22,
    fontWeight: "700",
    color: C.text,
    fontFamily: "monospace",
    letterSpacing: 3
  },
  codeUrgent: { color: C.destructive },
  secs: { fontSize: 12, color: C.textMuted },
  secsUrgent: { color: C.destructive, fontWeight: "600" },
  pinBtn: { paddingHorizontal: 6, paddingVertical: 8 },
  copyBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: C.surfaceHover,
    borderRadius: R.sm,
    minWidth: 64,
    alignItems: "center"
  },
  copyBtnDone: { backgroundColor: C.accentSoft },
  copyBtnText: { fontSize: 13, fontWeight: "600", color: C.accent },
  copyBtnTextDone: { color: C.accent }
});