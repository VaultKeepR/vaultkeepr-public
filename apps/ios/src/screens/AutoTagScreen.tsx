import { logger } from "@vaultkeepr/logger";
import React, { useState, useCallback, useRef, useEffect } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Animated } from
"react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import { BrainCircuit, Check, AlertCircle, ChevronLeft } from "lucide-react-native";
import { useVault } from "../context/VaultContext";
import { useLocale } from "../context/LocaleContext";
import { VaultKeepR_SLM, TAG_COLORS } from "@vaultkeepr/core";
import { C, R, useThemedStyles } from "../theme";
import { hapticLight, hapticSuccess } from "../lib/haptics";
import { useSecureScreen } from "../hooks/useSecureScreen";

type AutoTagState = "idle" | "running" | "done" | "error";

export default function AutoTagScreen() {
  const s = useThemedStyles(() => AutoTagStyles());
  const navigation = useNavigation();
  const { vault, setVault, persistVault } = useVault();
  useSecureScreen();
  const { t, locale } = useLocale();
  const isFr = locale === "fr";

  const [state, setState] = useState<AutoTagState>("idle");
  const [taggedCount, setTaggedCount] = useState(0);
  const [preview, setPreview] = useState<Record<string, string[]>>({});
  const [progress, setProgress] = useState({ done: 0, total: 0 });

  const entries = vault?.entries || [];
  const loginEntries = entries.filter(
    (e: any) => e.url && !e.type && e.folder !== "passkeys"
  );


  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(20)).current;
  useEffect(() => {
    Animated.parallel([
    Animated.timing(fadeAnim, { toValue: 1, duration: 400, useNativeDriver: true }),
    Animated.spring(slideAnim, { toValue: 0, useNativeDriver: true, tension: 60, friction: 12 })]
    ).start();
  }, []);

  const handleAutoTag = useCallback(async () => {
    if (loginEntries.length === 0) return;
    setState("running");
    setPreview({});
    setTaggedCount(0);
    setProgress({ done: 0, total: loginEntries.length });

    try {
      const engine = new VaultKeepR_SLM();
      const batch = loginEntries.map((e: any) => ({
        id: e.id,
        url: e.url || "",
        username: e.username || ""
      }));

      const result = await engine.categorizeEntries(batch, locale, (done, total) => {
        setProgress({ done, total });
      });

      if (!result?.tags) throw new Error("No tags returned");

      setPreview(result.tags);
      setTaggedCount(Object.keys(result.tags).length);
      setState("done");
      hapticSuccess();
    } catch (err) {
      logger.error("[AutoTag] Error:", err);
      setState("error");
    }
  }, [loginEntries, locale]);

  const handleApplyTags = useCallback(async () => {
    if (!vault) return;
    const updated = entries.map((entry: any) => {
      const newTags = preview[entry.id];
      if (!newTags) return entry;
      const existing = entry.tags || [];
      const merged = [...new Set([...existing, ...newTags])];
      return { ...entry, tags: merged, modifiedAt: Date.now() };
    });
    const newVault = { ...vault, entries: updated };
    setVault(newVault);
    await persistVault(newVault);
    hapticSuccess();
    navigation.goBack();
  }, [vault, entries, preview, setVault, persistVault, navigation]);

  const getSiteLabel = (url: string) => {
    try {
      return new URL(url.startsWith("http") ? url : `https://${url}`).hostname.replace(/^www\./, "");
    } catch {
      return url;
    }
  };

  const pct = progress.total > 0 ? Math.round(progress.done / progress.total * 100) : 0;

  return (
    <SafeAreaView style={s.container} edges={["top", "left", "right"]}>
      {}
      <View style={s.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={s.backBtn}>
          <ChevronLeft size={20} color={C.text} />
        </TouchableOpacity>
        <BrainCircuit size={20} color={C.accent} />
        <Text style={s.headerTitle}>
          {isFr ? "Auto-Tag IA" : "AI Auto-Tag"}
        </Text>
      </View>

      <ScrollView style={s.scroll} contentContainerStyle={s.content}>
        <Animated.View style={{ opacity: fadeAnim, transform: [{ translateY: slideAnim }] }}>
          {}
          <Text style={s.desc}>
            {isFr ?
            "L'IA analyse les URLs de vos identifiants pour suggerer des tags (banque, social, dev, etc.). Aucun mot de passe n'est envoye." :
            "AI analyzes your credential URLs to suggest tags (banking, social, dev, etc.). No passwords are sent."}
          </Text>

          {}
          {(state === "idle" || state === "error") &&
          <>
              {loginEntries.length === 0 ?
            <View style={s.emptyBox}>
                  <Text style={s.emptyText}>
                    {isFr ? "Aucune entree a categoriser." : "No entries to categorize."}
                  </Text>
                </View> :

            <TouchableOpacity
              style={s.startBtn}
              onPress={() => {hapticLight();handleAutoTag();}}
              activeOpacity={0.8}>
              
                  <BrainCircuit size={20} color="#fff" />
                  <Text style={s.startBtnText}>
                    {isFr ?
                `Taguer ${loginEntries.length} entree${loginEntries.length > 1 ? "s" : ""}` :
                `Tag ${loginEntries.length} entr${loginEntries.length > 1 ? "ies" : "y"}`}
                  </Text>
                </TouchableOpacity>
            }
              {state === "error" &&
            <View style={s.errorRow}>
                  <AlertCircle size={14} color="#ef4444" />
                  <Text style={s.errorText}>
                    {isFr ? "L'auto-tag a echoue. Reessayez plus tard." : "Auto-tag failed. Try again later."}
                  </Text>
                </View>
            }
            </>
          }

          {}
          {state === "running" &&
          <View style={s.progressBox}>
              <View style={s.progressTrack}>
                <Animated.View style={[s.progressFill, { width: `${pct}%` }]} />
              </View>
              <View style={s.progressRow}>
                <Text style={s.progressText}>
                  {isFr ?
                `Analyse de ${progress.done} / ${progress.total} entrees...` :
                `Analyzing ${progress.done} / ${progress.total} entries...`}
                </Text>
                <Text style={s.progressPct}>{pct}%</Text>
              </View>
              <ActivityIndicator color={C.accent} style={{ marginTop: 12 }} />
            </View>
          }

          {}
          {state === "done" &&
          <>
              <View style={s.doneRow}>
                <Check size={16} color="#22c55e" />
                <Text style={s.doneText}>
                  {isFr ?
                `${taggedCount} entree${taggedCount > 1 ? "s" : ""} taguee${taggedCount > 1 ? "s" : ""}` :
                `${taggedCount} entr${taggedCount > 1 ? "ies" : "y"} tagged`}
                </Text>
              </View>

              {Object.entries(preview).map(([entryId, tags]) => {
              const entry = entries.find((e: any) => e.id === entryId) as any;
              if (!entry) return null;
              return (
                <View key={entryId} style={s.resultCard}>
                    <Text style={s.resultSite} numberOfLines={1}>
                      {getSiteLabel(entry.url)}
                    </Text>
                    <View style={s.tagRow}>
                      {tags.map((tag) => {
                      const color = TAG_COLORS[tag] || C.textMuted;
                      return (
                        <View
                          key={tag}
                          style={[s.tagPill, { backgroundColor: `${color}18`, borderColor: `${color}30` }]}>
                          
                            <Text style={[s.tagPillText, { color }]}>{tag}</Text>
                          </View>);

                    })}
                    </View>
                  </View>);

            })}
            </>
          }
        </Animated.View>
      </ScrollView>

      {}
      {state === "done" && taggedCount > 0 &&
      <View style={s.footer}>
          <TouchableOpacity style={s.applyBtn} onPress={handleApplyTags} activeOpacity={0.8}>
            <Check size={18} color="#fff" />
            <Text style={s.applyBtnText}>
              {isFr ?
            `Appliquer les tags (${taggedCount})` :
            `Apply tags (${taggedCount})`}
            </Text>
          </TouchableOpacity>
        </View>
      }
    </SafeAreaView>);

}

const AutoTagStyles = () => StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
    backgroundColor: C.surface
  },
  backBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.04)",
    marginRight: 4
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: C.text,
    letterSpacing: -0.3
  },
  scroll: { flex: 1 },
  content: { padding: 20, paddingBottom: 40, gap: 16 },
  desc: {
    fontSize: 13,
    color: C.textMuted,
    lineHeight: 20,
    marginBottom: 4
  },
  emptyBox: {
    padding: 24,
    alignItems: "center"
  },
  emptyText: {
    fontSize: 13,
    color: C.textMuted
  },
  startBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    paddingVertical: 16,
    borderRadius: 14,
    backgroundColor: C.accent,
    shadowColor: C.accent,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 6
  },
  startBtnText: {
    fontSize: 15,
    fontWeight: "700",
    color: "#fff"
  },
  errorRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 8
  },
  errorText: {
    fontSize: 12,
    color: "#ef4444"
  },
  progressBox: {
    paddingVertical: 20
  },
  progressTrack: {
    width: "100%",
    height: 6,
    borderRadius: 999,
    backgroundColor: C.accentSoft,
    overflow: "hidden",
    marginBottom: 10
  },
  progressFill: {
    height: "100%",
    borderRadius: 999,
    backgroundColor: C.accent
  },
  progressRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center"
  },
  progressText: {
    fontSize: 12,
    color: C.textMuted
  },
  progressPct: {
    fontSize: 12,
    fontWeight: "600",
    color: C.accent
  },
  doneRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 4
  },
  doneText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#22c55e"
  },
  resultCard: {
    padding: 14,
    backgroundColor: C.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: C.border
  },
  resultSite: {
    fontSize: 14,
    fontWeight: "600",
    color: C.text,
    marginBottom: 8
  },
  tagRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6
  },
  tagPill: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1
  },
  tagPillText: {
    fontSize: 11,
    fontWeight: "600"
  },
  footer: {
    padding: 16,
    borderTopWidth: 1,
    borderTopColor: C.border,
    backgroundColor: C.bg
  },
  applyBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 16,
    borderRadius: 14,
    backgroundColor: C.accent,
    shadowColor: C.accent,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 6
  },
  applyBtnText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#fff"
  }
});