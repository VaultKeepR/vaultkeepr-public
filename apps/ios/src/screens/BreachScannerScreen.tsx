import React, { useState, useCallback, useRef } from "react";
import { useNavigation } from "@react-navigation/native";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  ActivityIndicator,
  Alert } from
"react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useVault } from "../context/VaultContext";
import { useLocale } from "../context/LocaleContext";
import {
  checkVaultBreaches,
  checkEmailBreaches,
  type BreachResult,
  type BreachReport,
  type EmailBreachReport,
  VaultKeepR_SLM,
  type BreachSummaryResult } from
"@vaultkeepr/core";
import { getEntryTitle } from "../lib/entryLabel";
import { IconChevronLeft, IconShield, IconSearch, IconAlertTriangle, IconMail, IconPlus, IconTrash, IconCheck } from "../components/Icons";
import { ChevronRight } from "lucide-react-native";
import { showSafeError } from "../lib/showSafeError";
import { C, R, shadows, useThemedStyles } from "../theme";
import { hapticMedium } from "../lib/haptics";
import { useSecureScreen } from "../hooks/useSecureScreen";
import AsyncStorage from "@react-native-async-storage/async-storage";

const EMAILS_STORAGE_KEY = "vk_monitored_emails";
const EMAIL_CONSENT_KEY = "vk_email_breach_consent";



let _slm: VaultKeepR_SLM | null = null;
function getSlm(): VaultKeepR_SLM {
  if (!_slm) _slm = new VaultKeepR_SLM();
  return _slm;
}

const SEVERITY_COLORS: Record<string, string> = {
  low: "#22c55e",
  medium: "#f59e0b",
  high: "#f97316",
  critical: "#ef4444"
};

export default function BreachScannerScreen() {
  const s = useThemedStyles(() => BreachScannerStyles());
  const { vault, setSelectedEntryId } = useVault();
  useSecureScreen();
  const { t } = useLocale();
  const navigation = useNavigation();

  const goBack = () => navigation.goBack();
  const entries = vault?.entries ?? [];

  const [scanning, setScanning] = useState(false);
  const [progress, setProgress] = useState({ current: 0, total: 0 });
  const [results, setResults] = useState<BreachResult[]>([]);
  const [report, setReport] = useState<BreachReport | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const [selectedBreach, setSelectedBreach] = useState<BreachResult | null>(null);
  const [aiAnalysis, setAiAnalysis] = useState<BreachSummaryResult | null>(null);
  const [aiLoading, setAiLoading] = useState(false);


  const [monitoredEmails, setMonitoredEmails] = useState<string[]>([]);
  const [newEmail, setNewEmail] = useState("");
  const [emailScanning, setEmailScanning] = useState(false);
  const [emailReport, setEmailReport] = useState<EmailBreachReport | null>(null);
  const [emailConsentOpen, setEmailConsentOpen] = useState(false);
  const emailAbortRef = useRef<AbortController | null>(null);

  const loadMonitoredEmails = useCallback(async () => {
    try {
      const raw = await AsyncStorage.getItem(EMAILS_STORAGE_KEY);
      if (raw) setMonitoredEmails(JSON.parse(raw));
    } catch {}
  }, []);

  React.useEffect(() => {loadMonitoredEmails();}, [loadMonitoredEmails]);

  const saveMonitoredEmails = useCallback((emails: string[]) => {
    setMonitoredEmails(emails);
    AsyncStorage.setItem(EMAILS_STORAGE_KEY, JSON.stringify(emails)).catch(() => {});
  }, []);

  const addEmail = () => {
    const email = newEmail.trim();
    if (!email || !email.includes("@")) return;
    if (monitoredEmails.includes(email)) return;
    saveMonitoredEmails([...monitoredEmails, email]);
    setNewEmail("");
  };

  const removeEmail = (email: string) => {
    saveMonitoredEmails(monitoredEmails.filter((e) => e !== email));
  };

  const runEmailScan = useCallback(async () => {
    if (monitoredEmails.length === 0) return;
    const ac = new AbortController();
    emailAbortRef.current = ac;
    setEmailScanning(true);
    setEmailReport(null);
    hapticMedium();
    try {
      const result = await checkEmailBreaches(monitoredEmails, { signal: ac.signal });
      if (!ac.signal.aborted) setEmailReport(result);
    } catch {

    } finally {
      setEmailScanning(false);
      emailAbortRef.current = null;
    }
  }, [monitoredEmails]);

  const startEmailScan = useCallback(async () => {
    if (monitoredEmails.length === 0) return;

    let consent = false;
    try {
      const stored = await AsyncStorage.getItem(EMAIL_CONSENT_KEY);
      consent = stored === "true";
    } catch {}
    if (!consent) {
      setEmailConsentOpen(true);
      return;
    }
    runEmailScan();
  }, [monitoredEmails, runEmailScan]);

  const confirmEmailConsent = async () => {
    await AsyncStorage.setItem(EMAIL_CONSENT_KEY, "true").catch(() => {});
    setEmailConsentOpen(false);
    runEmailScan();
  };

  const startScan = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setScanning(true);
    setResults([]);
    setReport(null);
    hapticMedium();

    try {
      const result = await checkVaultBreaches(entries, {
        signal: controller.signal,
        onProgress: (r, idx, total) => {
          setProgress({ current: idx + 1, total });
          setResults((prev) => [...prev, r]);
        }
      });
      setReport(result);
    } catch {

    } finally {
      setScanning(false);
    }
  }, [entries]);

  const stopScan = useCallback(() => {
    abortRef.current?.abort();
    setScanning(false);
  }, []);

  const breached = results.filter((r) => r.breachCount > 0);

  const openBreachDetail = useCallback(async (r: BreachResult) => {
    setSelectedBreach(r);
    setAiAnalysis(null);
    setAiLoading(true);
    hapticMedium();
    try {
      const lang = t("common.lang") === "fr" ? "fr" : "en";
      const analysis = await getSlm().summarizeBreach(r.breachCount, r.url || "", lang);
      setAiAnalysis(analysis);
    } catch {

    } finally {
      setAiLoading(false);
    }
  }, [t]);


  if (selectedBreach) {
    const vaultEntry = entries.find((e) => e.id === selectedBreach.entryId);
    const title = vaultEntry ? getEntryTitle(vaultEntry) : selectedBreach.url || "—";
    const sevColor = aiAnalysis ? SEVERITY_COLORS[aiAnalysis.severity] || C.accent : C.accent;

    return (
      <SafeAreaView style={s.container}>
        <View style={s.header}>
          <TouchableOpacity style={s.backBtn} onPress={() => setSelectedBreach(null)} activeOpacity={0.7}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              <IconChevronLeft size={22} color={C.accent} />
              <Text style={s.backText}>{t("common.back")}</Text>
            </View>
          </TouchableOpacity>
          <Text style={s.headerTitle} numberOfLines={1}>{title}</Text>
        </View>
        <ScrollView style={s.scroll} contentContainerStyle={s.scrollContent} showsVerticalScrollIndicator={false}>
          {}
          <View style={[s.infoCard, { borderColor: "rgba(239,68,68,0.2)" }]}>
            <Text style={[s.infoTitle, { color: "#ef4444" }]}>
              {selectedBreach.breachCount.toLocaleString()} {t("breachScanner.foundBreaches")}
            </Text>
            <Text style={s.infoText}>{selectedBreach.username} — {selectedBreach.url || "—"}</Text>
          </View>

          {}
          {aiLoading &&
          <View style={{ alignItems: "center", padding: 24 }}>
              <ActivityIndicator color={C.accent} />
              <Text style={[s.infoText, { marginTop: 8 }]}>AI analysis...</Text>
            </View>
          }

          {aiAnalysis &&
          <>
              {}
              <View style={{ flexDirection: "row", gap: 8, marginBottom: 12 }}>
                <View style={[s.severityBadge, { backgroundColor: `${sevColor}20`, borderColor: `${sevColor}40` }]}>
                  <Text style={[s.severityText, { color: sevColor }]}>{aiAnalysis.severity.toUpperCase()}</Text>
                </View>
                <View style={{ flex: 1, justifyContent: "center" }}>
                  <Text style={{ fontSize: 14, fontWeight: "600", color: C.text }}>{aiAnalysis.riskType}</Text>
                </View>
              </View>

              {}
              <View style={[s.infoCard, { marginBottom: 12 }]}>
                <Text style={s.infoText}>{aiAnalysis.summary}</Text>
              </View>

              {}
              {aiAnalysis.dataAtRisk.length > 0 &&
            <View style={[s.infoCard, { marginBottom: 12 }]}>
                  <Text style={[s.sectionTitle, { marginBottom: 8 }]}>{t("breachScanner.dataAtRisk") || "Data at Risk"}</Text>
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                    {aiAnalysis.dataAtRisk.map((d, i) =>
                <View key={i} style={s.dataPill}>
                        <Text style={s.dataPillText}>{d}</Text>
                      </View>
                )}
                  </View>
                </View>
            }

              {}
              {aiAnalysis.actions.length > 0 &&
            <View style={[s.infoCard, { marginBottom: 12 }]}>
                  <Text style={[s.sectionTitle, { marginBottom: 8 }]}>{t("breachScanner.actions") || "Recommended Actions"}</Text>
                  {aiAnalysis.actions.map((a, i) =>
              <View key={i} style={{ flexDirection: "row", gap: 8, marginBottom: 6 }}>
                      <ChevronRight size={12} color={C.accent} />
                      <Text style={[s.infoText, { flex: 1 }]}>{a}</Text>
                    </View>
              )}
                </View>
            }

              {}
              {aiAnalysis.contextNote ?
            <View style={s.infoCard}>
                  <Text style={[s.infoText, { fontStyle: "italic" }]}>{aiAnalysis.contextNote}</Text>
                </View> :
            null}
            </>
          }
        </ScrollView>
      </SafeAreaView>);

  }

  return (
    <SafeAreaView style={s.container}>
      {}
      <View style={s.header}>
        <TouchableOpacity
          style={s.backBtn}
          onPress={goBack}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          activeOpacity={0.7}>
          
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <IconChevronLeft size={22} color={C.accent} />
            <Text style={s.backText}>{t("common.back")}</Text>
          </View>
        </TouchableOpacity>
        <Text style={s.headerTitle}>{t("breachScanner.title")}</Text>
      </View>

      <ScrollView
        style={s.scroll}
        contentContainerStyle={s.scrollContent}
        showsVerticalScrollIndicator={false}>
        
        {}
        <View style={s.infoCard}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 6 }}>
            <IconSearch size={16} color={C.text} />
            <Text style={s.infoTitle}>{t("breachScanner.subtitle")}</Text>
          </View>
          <Text style={s.infoText}>
            {t("breachScanner.dataSecurity")}
          </Text>
        </View>

        {}
        <View style={[s.infoCard, { marginBottom: 16 }]}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 4 }}>
            <IconMail size={16} color={C.accent} />
            <Text style={s.infoTitle}>{t("breachScanner.emailSection")}</Text>
          </View>
          <Text style={s.infoText}>{t("breachScanner.emailSectionDesc")}</Text>

          {}
          <View style={s.emailAddRow}>
            <TextInput
              style={s.emailInput}
              value={newEmail}
              onChangeText={setNewEmail}
              placeholder={t("breachScanner.emailPlaceholder")}
              placeholderTextColor={C.placeholder}
              autoCapitalize="none"
              keyboardType="email-address"
              autoCorrect={false} />
            
            <TouchableOpacity style={s.emailAddBtn} onPress={addEmail} activeOpacity={0.7}>
              <IconPlus size={16} color="#fff" />
              <Text style={s.emailAddBtnText}>{t("breachScanner.emailAdd")}</Text>
            </TouchableOpacity>
          </View>

          {}
          {monitoredEmails.length === 0 ?
          <Text style={[s.infoText, { marginTop: 8 }]}>{t("breachScanner.emailNoemails")}</Text> :

          <View style={{ marginTop: 8 }}>
              {monitoredEmails.map((email) => {
              const emailRes = emailReport?.results?.find((r) => r.email === email);
              const isBreached = !!emailRes?.found;
              return (
                <View key={email} style={[s.emailRow, {
                  backgroundColor: isBreached ? "rgba(239,68,68,0.08)" : emailRes?.checked ? "rgba(34,197,94,0.05)" : C.surfaceHover,
                  borderColor: isBreached ? "rgba(239,68,68,0.2)" : C.border
                }]}>
                    <Text style={[s.emailRowText, { flex: 1 }]} numberOfLines={1}>{email}</Text>
                    {isBreached &&
                  <Text style={{ fontSize: 11, color: "#ef4444", fontWeight: "700", marginRight: 8 }}>
                        {emailRes!.breachCount}×
                      </Text>
                  }
                    {emailRes?.checked && !isBreached &&
                  <View style={{ marginRight: 8 }}><IconCheck size={13} color={C.success} /></View>
                  }
                    <TouchableOpacity onPress={() => removeEmail(email)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} activeOpacity={0.7}>
                      <IconTrash size={14} color={C.textMuted} />
                    </TouchableOpacity>
                  </View>);

            })}
            </View>
          }

          {}
          {monitoredEmails.length > 0 && !emailScanning &&
          <TouchableOpacity style={s.emailScanBtn} onPress={startEmailScan} activeOpacity={0.7}>
              <IconMail size={14} color={C.accent} />
              <Text style={s.emailScanBtnText}>{t("breachScanner.emailScan")}</Text>
            </TouchableOpacity>
          }

          {}
          {emailConsentOpen &&
          <View style={s.emailConsentCard}>
              <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-start" }}>
                <IconAlertTriangle size={16} color={C.warning} style={{ marginTop: 2 }} />
                <View style={{ flex: 1 }}>
                  <Text style={s.emailConsentTitle}>{t("breachScanner.emailConsentTitle")}</Text>
                  <Text style={s.infoText}>{t("breachScanner.emailConsentBody")}</Text>
                </View>
              </View>
              <View style={{ flexDirection: "row", gap: 8, marginTop: 10 }}>
                <TouchableOpacity style={[s.emailConsentBtn, { backgroundColor: C.accentSoft, borderColor: "rgba(227,106,100,0.4)" }]} onPress={confirmEmailConsent} activeOpacity={0.7}>
                  <Text style={{ color: C.accent, fontSize: 12, fontWeight: "600" }}>{t("breachScanner.emailConsentAgree")}</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[s.emailConsentBtn, { backgroundColor: "rgba(100,116,139,0.1)", borderColor: "rgba(100,116,139,0.3)" }]} onPress={() => setEmailConsentOpen(false)} activeOpacity={0.7}>
                  <Text style={{ color: C.textMuted, fontSize: 12, fontWeight: "600" }}>{t("common.cancel")}</Text>
                </TouchableOpacity>
              </View>
            </View>
          }

          {}
          {emailScanning &&
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 10 }}>
              <ActivityIndicator color={C.accent} size="small" />
              <Text style={s.progressText}>{t("breachScanner.emailScanning")}</Text>
            </View>
          }

          {}
          {emailReport &&
          <View style={[s.resultBanner, { marginTop: 10, backgroundColor: emailReport.breachedCount > 0 ? "rgba(239,68,68,0.08)" : "rgba(34,197,94,0.08)", borderColor: emailReport.breachedCount > 0 ? "rgba(239,68,68,0.2)" : "rgba(34,197,94,0.2)" }]}>
              {emailReport.breachedCount > 0 ?
            <>
                  <IconAlertTriangle size={18} color="#ef4444" />
                  <Text style={[s.resultBannerText, { color: "#ef4444" }]}>
                    {t("breachScanner.emailBreachedCount").replace("{count}", String(emailReport.breachedCount))}
                  </Text>
                </> :

            <>
                  <IconCheck size={18} color="#22c55e" />
                  <Text style={[s.resultBannerText, { color: "#22c55e" }]}>{t("breachScanner.emailNoBreaches")}</Text>
                </>
            }
            </View>
          }
        </View>

        {}
        {!scanning && !report &&
        <TouchableOpacity
          style={s.scanBtn}
          onPress={startScan}
          activeOpacity={0.85}>
          
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <IconShield size={16} color="#fff" />
              <Text style={s.scanBtnText}>{t("breachScanner.startScan")}</Text>
            </View>
          </TouchableOpacity>
        }

        {}
        {scanning &&
        <View style={s.progressSection}>
            <View style={s.progressHeader}>
              <ActivityIndicator color={C.accent} size="small" />
              <Text style={s.progressText}>
                {t("breachScanner.scanning")} {progress.current}/{progress.total}
              </Text>
              <TouchableOpacity onPress={stopScan} activeOpacity={0.7}>
                <Text style={s.stopText}>{t("breachScanner.stopScan")}</Text>
              </TouchableOpacity>
            </View>
            <View style={s.progressBarBg}>
              <View
              style={[
              s.progressBarFill,
              {
                width: `${
                progress.total > 0 ?
                progress.current / progress.total * 100 :
                0}%`

              }]
              } />
            
            </View>
          </View>
        }

        {}
        {report &&
        <View
          style={[
          s.resultBanner,
          breached.length > 0 ?
          { backgroundColor: "rgba(239,68,68,0.08)", borderColor: "rgba(239,68,68,0.2)" } :
          { backgroundColor: "rgba(34,197,94,0.08)", borderColor: "rgba(34,197,94,0.2)" }]
          }>
          
            <Text
            style={[
            s.resultBannerText,
            { color: breached.length > 0 ? "#ef4444" : "#22c55e" }]
            }>
            
              {breached.length > 0 ?
            t("breachScanner.breachedCount").replace("{count}", String(breached.length)) + ` / ${report.checkedCount}` :
            t("breachScanner.noBreaches")}
            </Text>
            <TouchableOpacity
            style={s.rescanBtn}
            onPress={() => {
              setReport(null);
              setResults([]);
            }}
            activeOpacity={0.7}>
            
              <Text style={s.rescanText}>{t("breachScanner.retry")}</Text>
            </TouchableOpacity>
          </View>
        }

        {}
        {breached.length > 0 &&
        <View style={{ marginTop: 12 }}>
            <Text style={s.sectionTitle}>
              {t("breachScanner.resultsTitle")} ({breached.length})
            </Text>
            {breached.map((r) => {
            const vaultEntry = entries.find((e) => e.id === r.entryId);
            const title = vaultEntry ? getEntryTitle(vaultEntry) : r.url || r.username || "—";
            return (
              <TouchableOpacity
                key={r.entryId}
                style={s.breachRow}
                onPress={() => openBreachDetail(r)}
                activeOpacity={0.7}>
                
                  <View style={s.breachInfo}>
                    <Text style={s.breachTitle} numberOfLines={1}>
                      {title}
                    </Text>
                    <Text style={s.breachSub} numberOfLines={1}>
                      {r.username}
                    </Text>
                  </View>
                  <View style={s.breachBadge}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                      <IconAlertTriangle size={12} color="#ef4444" />
                      <Text style={s.breachBadgeText}>{r.breachCount.toLocaleString()} {t("breachScanner.foundBreaches")}</Text>
                    </View>
                  </View>
                </TouchableOpacity>);

          })}
          </View>
        }
      </ScrollView>
    </SafeAreaView>);

}

const BreachScannerStyles = () => StyleSheet.create({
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

  infoCard: {
    padding: 16,
    borderRadius: R.md,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    marginBottom: 16
  },
  infoTitle: { fontSize: 15, fontWeight: "600", color: C.text, marginBottom: 6 },
  infoText: { fontSize: 12, color: C.textMuted, lineHeight: 18 },

  emailAddRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 10 },
  emailInput: {
    flex: 1,
    height: 40,
    borderRadius: 8,
    paddingHorizontal: 10,
    color: C.text,
    backgroundColor: C.inputBg,
    borderWidth: 1,
    borderColor: C.border,
    fontSize: 13
  },
  emailAddBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    height: 40,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: C.accent
  },
  emailAddBtnText: { color: "#fff", fontSize: 12, fontWeight: "600" },
  emailRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 8,
    paddingHorizontal: 10,
    marginBottom: 6,
    borderRadius: 8,
    borderWidth: 1
  },
  emailRowText: { fontSize: 12, color: C.text },
  emailScanBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginTop: 10,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: "rgba(129,140,248,0.08)",
    borderWidth: 1,
    borderColor: "rgba(129,140,248,0.3)"
  },
  emailScanBtnText: { color: C.accent, fontSize: 12, fontWeight: "600" },
  emailConsentCard: {
    marginTop: 10,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "rgba(245,158,11,0.4)",
    backgroundColor: "rgba(245,158,11,0.08)"
  },
  emailConsentTitle: { fontSize: 12, fontWeight: "600", color: C.text, marginBottom: 2 },
  emailConsentBtn: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1
  },

  scanBtn: {
    backgroundColor: C.accent,
    padding: 14,
    borderRadius: R.md,
    alignItems: "center",
    ...shadows.primaryBtn
  },
  scanBtnText: { color: "#fff", fontSize: 15, fontWeight: "600" },

  progressSection: { marginBottom: 16 },
  progressHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 8
  },
  progressText: { fontSize: 13, color: C.text, flex: 1 },
  stopText: { fontSize: 12, color: C.textMuted },
  progressBarBg: {
    width: "100%",
    height: 4,
    borderRadius: 2,
    backgroundColor: C.border,
    overflow: "hidden"
  },
  progressBarFill: {
    height: "100%",
    backgroundColor: C.accent,
    borderRadius: 2
  },

  resultBanner: {
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
    borderRadius: R.md,
    borderWidth: 1,
    gap: 10
  },
  resultBannerText: { fontSize: 13, fontWeight: "500", flex: 1 },
  rescanBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: C.border
  },
  rescanText: { fontSize: 11, color: C.textMuted },

  sectionTitle: {
    fontSize: 14,
    fontWeight: "600",
    color: C.text,
    marginBottom: 10
  },
  breachRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    paddingHorizontal: 14,
    marginBottom: 6,
    borderRadius: R.md,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: "rgba(239,68,68,0.15)"
  },
  breachInfo: { flex: 1, minWidth: 0 },
  breachTitle: { fontSize: 14, fontWeight: "500", color: C.text },
  breachSub: { fontSize: 11, color: C.textMuted, marginTop: 2 },
  breachBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
    backgroundColor: "rgba(239,68,68,0.12)",
    marginLeft: 10
  },
  breachBadgeText: { fontSize: 11, fontWeight: "600", color: "#ef4444" },
  severityBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    alignSelf: "flex-start"
  },
  severityText: { fontSize: 11, fontWeight: "700", letterSpacing: 0.5 },
  dataPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: "rgba(239,68,68,0.08)",
    borderWidth: 1,
    borderColor: "rgba(239,68,68,0.15)"
  },
  dataPillText: { fontSize: 11, color: "#ef4444", fontWeight: "500" }
});