import React, { useMemo, useState } from "react";
import { useNavigation, type NavigationProp } from "@react-navigation/native";
import type { RootStackParamList } from "../navigation/RootNavigator";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet } from
"react-native";
import Svg, { Circle } from "react-native-svg";
import { SafeAreaView } from "react-native-safe-area-context";
import { useVault } from "../context/VaultContext";
import { useLocale } from "../context/LocaleContext";
import { useDemoMode } from "../context/DemoContext";
import {
  analyzeVaultHealth,
  type PasswordStrength,
  type PasswordHealthEntry } from
"@vaultkeepr/core";
import { getEntryTitle } from "../lib/entryLabel";
import { IconChevronLeft, IconAlertTriangle } from "../components/Icons";
import { C, R, shadows, useThemedStyles } from "../theme";
import { hapticLight } from "../lib/haptics";
import { useSecureScreen } from "../hooks/useSecureScreen";



function getScoreColor(score: number): string {
  if (score >= 75) return "#22c55e";
  if (score >= 50) return "#3b82f6";
  if (score >= 25) return "#f59e0b";
  return "#ef4444";
}



function ScoreRing({ score, size = 120 }: {score: number;size?: number;}) {
  const strokeWidth = 6;
  const r = (size - strokeWidth * 2) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ - score / 100 * circ;
  const color = getScoreColor(score);

  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <Svg width={size} height={size} style={{ transform: [{ rotate: "-90deg" }] }}>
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
      <View style={StyleSheet.absoluteFill as any}>
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
          <Text style={{ fontSize: size * 0.28, fontWeight: "700", color, lineHeight: size * 0.33 }}>
            {score}
          </Text>
          <Text style={{ fontSize: 11, color: C.textMuted }}>/ 100</Text>
        </View>
      </View>
    </View>);

}



function StatCard({ label, value, color }: {label: string;value: number;color: string;}) {
  const s = useThemedStyles(() => PasswordHealthStyles());
  return (
    <View style={s.statCard}>
      <Text style={[s.statValue, { color }]}>{value}</Text>
      <Text style={s.statLabel}>{label}</Text>
    </View>);

}



type FilterKey = PasswordStrength | "reused" | "expired" | null;

export default function PasswordHealthScreen() {
  const s = useThemedStyles(() => PasswordHealthStyles());
  const { vault, setSelectedEntryId } = useVault();
  useSecureScreen();
  const { t } = useLocale();
  const navigation = useNavigation<NavigationProp<RootStackParamList>>();
  const goBack = () => navigation.goBack();

  const STRENGTH_CFG: Record<
    PasswordStrength,
    {color: string;bg: string;label: string;}> =
  {
    critical: { color: "#ef4444", bg: "rgba(239,68,68,0.12)", label: t("securityHealthDetails.critical") },
    weak: { color: "#f59e0b", bg: "rgba(245,158,11,0.12)", label: t("securityHealthDetails.weak") },
    fair: { color: "#3b82f6", bg: "rgba(59,130,246,0.12)", label: t("securityHealthDetails.fair") },
    strong: { color: "#22c55e", bg: "rgba(34,197,94,0.12)", label: t("securityHealthDetails.strong") }
  };

  const translateIssue = (issue: string) => {
    if (issue.includes("Empty password")) return t("securityHealthDetails.issueEmpty");
    if (issue.includes("Too short")) return t("securityHealthDetails.issueTooShort");
    if (issue.includes("Not enough character types")) return t("securityHealthDetails.issueDiversity");
    if (issue.includes("No digit or symbol")) return t("securityHealthDetails.issueNoDigitSymbol");
    if (issue.includes("Too many repeated characters")) return t("securityHealthDetails.issueRepeated");
    if (issue.includes("Common password")) return t("securityHealthDetails.issueCommon");
    if (issue.includes("Single repeated character") || issue.includes("Predictable sequence")) return t("securityHealthDetails.issuePattern");
    if (issue.includes("Reused on")) {
      const match = issue.match(/\d+/);
      const count = match ? match[0] : "0";
      return t("securityHealthDetails.issueReused").replace("{count}", count);
    }
    if (issue.includes("Old password")) {
      const match = issue.match(/\d+/);
      const months = match ? match[0] : "0";
      return t("securityHealthDetails.issueOld").replace("{months}", months);
    }
    if (issue.includes("Password expired")) {
      const monthsMatch = issue.match(/(\d+) months/);
      const daysMatch = issue.match(/max (\d+)/);
      return t("securityHealthDetails.issueExpired").
      replace("{months}", monthsMatch ? monthsMatch[1] : "?").
      replace("{days}", daysMatch ? daysMatch[1] : "365");
    }
    return issue;
  };

  const { isDemoMode, demoEntries } = useDemoMode();
  const entries = isDemoMode ? demoEntries : vault?.entries ?? [];
  const report = useMemo(() => analyzeVaultHealth(entries), [entries]);

  const [filter, setFilter] = useState<FilterKey>(null);
  const [showAll, setShowAll] = useState(false);

  const filteredEntries = useMemo(() => {
    let list = report.entries;
    if (filter === "reused") {
      list = list.filter((e) => e.reusedWith.length > 0);
    } else if (filter === "expired") {
      list = list.filter((e) => e.expired);
    } else if (filter) {
      list = list.filter((e) => e.strength === filter);
    }
    list = [...list].sort((a, b) => a.score - b.score);
    return showAll ? list : list.slice(0, 15);
  }, [report, filter, showAll]);

  const totalFiltered = useMemo(() => {
    if (filter === "reused") return report.entries.filter((e) => e.reusedWith.length > 0).length;
    if (filter === "expired") return report.entries.filter((e) => e.expired).length;
    if (filter) return report.entries.filter((e) => e.strength === filter).length;
    return report.entries.length;
  }, [report, filter]);

  if (report.stats.total === 0) {
    return (
      <SafeAreaView style={s.container}>
        <Header onBack={goBack} t={t} />
        <View style={s.emptyState}>
          <Text style={s.emptyTitle}>{t("securityHealthDetails.noData")}</Text>
          <Text style={s.emptyHint}>
            {t("securityHealthDetails.noDataHint")}
          </Text>
        </View>
      </SafeAreaView>);

  }

  const FILTERS: {key: FilterKey;label: string;color: string;}[] = [
  { key: null, label: t("securityHealthDetails.all"), color: C.text },
  { key: "critical", label: t("securityHealthDetails.critical"), color: "#ef4444" },
  { key: "weak", label: t("securityHealthDetails.weak"), color: "#f59e0b" },
  { key: "fair", label: t("securityHealthDetails.fair"), color: "#3b82f6" },
  { key: "strong", label: t("securityHealthDetails.strong"), color: "#22c55e" },
  { key: "reused", label: t("securityHealthDetails.reused"), color: "#a855f7" },
  ...(report.stats.expired > 0 ? [{ key: "expired" as FilterKey, label: t("securityHealthDetails.expired"), color: "#f97316" }] : [])];


  return (
    <SafeAreaView style={s.container}>
      <Header onBack={goBack} t={t} />
      <ScrollView
        style={s.scroll}
        contentContainerStyle={s.scrollContent}
        showsVerticalScrollIndicator={false}>
        
        {}
        <View style={s.scoreSection}>
          <ScoreRing score={report.overallScore} />
          <View style={s.scoreInfo}>
            <Text style={s.scoreTitle}>{t("securityHealthDetails.title")}</Text>
            <Text style={s.scoreHint}>
              {report.overallScore >= 75 ?
              t("securityHealthDetails.statusExcellent") :
              report.overallScore >= 50 ?
              t("securityHealthDetails.statusGood") :
              report.overallScore >= 25 ?
              t("securityHealthDetails.statusWarning") :

              <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                    <IconAlertTriangle size={14} color={C.destructive} />
                    <Text style={[s.scoreHint, { color: C.destructive }]}>{t("securityHealthDetails.statusCritical")}</Text>
                  </View>
              }
            </Text>
          </View>
        </View>

        <View style={s.statsRow}>
          <StatCard label={t("securityHealthDetails.critical")} value={report.stats.critical} color="#ef4444" />
          <StatCard label={t("securityHealthDetails.weak")} value={report.stats.weak} color="#f59e0b" />
          <StatCard label={t("securityHealthDetails.fair")} value={report.stats.fair} color="#3b82f6" />
          <StatCard label={t("securityHealthDetails.strong")} value={report.stats.strong} color="#22c55e" />
          {report.stats.reused > 0 &&
          <StatCard label={t("securityHealthDetails.reused")} value={report.stats.reused} color="#a855f7" />
          }
          {report.stats.expired > 0 &&
          <StatCard label={t("securityHealthDetails.expired")} value={report.stats.expired} color="#f97316" />
          }
        </View>

        {}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={s.filterScroll}
          contentContainerStyle={s.filterRow}>
          
          {FILTERS.map((f) => {
            const isActive = filter === f.key;
            return (
              <TouchableOpacity
                key={f.key ?? "all"}
                style={[
                s.filterChip,
                isActive && { borderColor: f.color, backgroundColor: `${f.color}15` }]
                }
                onPress={() => {
                  hapticLight();
                  setFilter(isActive ? null : f.key);
                  setShowAll(false);
                }}
                activeOpacity={0.7}>
                
                <Text
                  style={[
                  s.filterChipText,
                  isActive && { color: f.color, fontWeight: "600" }]
                  }>
                  
                  {f.label}
                </Text>
              </TouchableOpacity>);

          })}
        </ScrollView>

        {}
        {filteredEntries.map((entry) => {
          const cfg = STRENGTH_CFG[entry.strength];
          const title = getEntryTitle(
            entries.find((e) => e.id === entry.entryId)!
          );
          return (
            <TouchableOpacity
              key={entry.entryId}
              style={s.entryRow}
              onPress={() => {
                hapticLight();
                setSelectedEntryId(entry.entryId);

                navigation.navigate("Detail");
              }}
              activeOpacity={0.7}>
              
              <View style={s.entryInfo}>
                <Text style={s.entryTitle} numberOfLines={1}>
                  {isDemoMode ? "Demo Login" : title}
                </Text>
                {entry.issues.length > 0 &&
                <Text style={s.entryIssue} numberOfLines={1}>
                    {translateIssue(entry.issues[0])}
                  </Text>
                }
              </View>
              <View style={[s.scoreBadge, { backgroundColor: cfg.bg }]}>
                <Text style={[s.scoreBadgeText, { color: cfg.color }]}>
                  {entry.score}
                </Text>
              </View>
            </TouchableOpacity>);

        })}

        {}
        {!showAll && totalFiltered > 15 &&
        <TouchableOpacity
          style={s.showMoreBtn}
          onPress={() => setShowAll(true)}
          activeOpacity={0.7}>
          
            <Text style={s.showMoreText}>
              {t("securityHealthDetails.all")} ({totalFiltered})
            </Text>
          </TouchableOpacity>
        }
      </ScrollView>
    </SafeAreaView>);

}

function Header({ onBack, t }: {onBack: () => void;t: (k: string) => string;}) {
  const s = useThemedStyles(() => PasswordHealthStyles());
  return (
    <View style={s.header}>
      <TouchableOpacity
        style={s.backBtn}
        onPress={onBack}
        hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        activeOpacity={0.7}>
        
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
          <IconChevronLeft size={22} color={C.accent} />
          <Text style={s.backText}>{t("common.back")}</Text>
        </View>
      </TouchableOpacity>
      <Text style={s.headerTitle}>{t("securityHealthDetails.title")}</Text>
    </View>);

}



const PasswordHealthStyles = () => StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg },
  scroll: { flex: 1 },
  scrollContent: { padding: 16, paddingBottom: 100 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    paddingVertical: 8,
    minHeight: 48,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
    backgroundColor: C.surface,
    ...shadows.header
  },
  backBtn: { minWidth: 44, minHeight: 44, justifyContent: "center", paddingHorizontal: 12 },
  backText: { color: C.accent, fontSize: 17, fontWeight: "600" },
  headerTitle: { fontSize: 17, fontWeight: "600", color: C.text, flex: 1 },

  scoreSection: {
    flexDirection: "row",
    alignItems: "center",
    gap: 20,
    marginBottom: 20
  },
  scoreInfo: { flex: 1 },
  scoreTitle: { fontSize: 18, fontWeight: "700", color: C.text, marginBottom: 4 },
  scoreHint: { fontSize: 13, color: C.textMuted, lineHeight: 19 },

  statsRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 16,
    flexWrap: "wrap"
  },
  statCard: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: R.md,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: "center",
    minWidth: 60
  },
  statValue: { fontSize: 22, fontWeight: "700", lineHeight: 26 },
  statLabel: { fontSize: 10, color: C.textMuted, marginTop: 2 },

  filterScroll: { marginBottom: 16 },
  filterRow: { gap: 6 },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: "transparent"
  },
  filterChipText: { fontSize: 12, color: C.textMuted },

  entryRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginBottom: 6,
    borderRadius: R.md,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border
  },
  entryInfo: { flex: 1, minWidth: 0 },
  entryTitle: { fontSize: 14, fontWeight: "500", color: C.text },
  entryIssue: { fontSize: 11, color: C.textMuted, marginTop: 2 },
  scoreBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
    marginLeft: 10
  },
  scoreBadgeText: { fontSize: 13, fontWeight: "700" },

  showMoreBtn: {
    marginTop: 8,
    paddingVertical: 12,
    borderRadius: R.md,
    borderWidth: 1,
    borderColor: C.border,
    borderStyle: "dashed",
    alignItems: "center"
  },
  showMoreText: { fontSize: 12, color: C.textMuted },

  emptyState: { flex: 1, alignItems: "center", justifyContent: "center", padding: 32 },
  emptyTitle: { fontSize: 18, fontWeight: "600", color: C.text, marginBottom: 8 },
  emptyHint: { fontSize: 14, color: C.textMuted, textAlign: "center" }
});