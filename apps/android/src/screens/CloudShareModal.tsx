import { logger } from "@vaultkeepr/logger";
import React, { useState } from "react";
import {
  View, Text, StyleSheet, TouchableOpacity,
  ActivityIndicator, ScrollView, Alert, Modal, Platform } from
"react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Share as RNShare } from "react-native";
import { createCloudSharePayload } from "@vaultkeepr/cloud";
import type { CloudFile } from "@vaultkeepr/core";
import { useLocale } from "../context/LocaleContext";
import { usePremium } from "../context/PremiumContext";
import { C, R, shadows, useThemedStyles } from "../theme";
import { IconChevronLeft, IconCheck, IconCopy, IconLock, IconGlobe, IconShield, IconCrown } from "../components/Icons";
import { copyWithAutoClear } from "../lib/secureClipboard";
import { useSecureScreen } from "../hooks/useSecureScreen";

const API_BASE = process.env.EXPO_PUBLIC_API_URL || "https://app.vaultkeepr.xyz";
const SHARE_BASE_PUBLIC = "https://cloud.vaultkeepr.xyz";
const SHARE_BASE_PRIVATE = "https://secret.vaultkeepr.xyz";

type TTL = "1h" | "24h" | "7d" | "evergreen";
type MaxViews = 0 | 1 | 5 | 10;

function SegCtrl<T extends string | number>({
  options, value, onChange, disabled = false





}: {options: {value: T;label: string;}[];value: T;onChange: (v: T) => void;disabled?: boolean;}) {
  return (
    <View style={[seg.wrap, disabled && { opacity: 0.5 }]}>
      {options.map((o) => {
        const a = o.value === value;
        return (
          <TouchableOpacity key={String(o.value)} onPress={() => !disabled && onChange(o.value)}
          activeOpacity={0.75} style={[seg.btn, a && seg.btnActive]}>
            <Text style={[seg.label, a && seg.labelActive]}>{o.label}</Text>
          </TouchableOpacity>);

      })}
    </View>);

}

const seg = StyleSheet.create({
  wrap: { flexDirection: "row", backgroundColor: "rgba(0,0,0,0.35)", borderRadius: 12, padding: 3, borderWidth: 1, borderColor: "rgba(255,255,255,0.05)", gap: 3 },
  btn: { flex: 1, alignItems: "center", paddingVertical: 8, borderRadius: 9 },
  btnActive: { backgroundColor: "rgba(227,106,100,0.18)", borderWidth: 1, borderColor: "rgba(227,106,100,0.35)" },
  label: { fontSize: 13, fontWeight: "500", color: "rgba(255,255,255,0.4)" },
  labelActive: { color: "#E36A64", fontWeight: "700" }
});

export interface CloudShareModalProps {
  file: CloudFile;
  masterKeyHex: string;
  walletAddress: string;
  onClose: () => void;
}

export function CloudShareModal({ file, masterKeyHex, walletAddress, onClose }: CloudShareModalProps) {
  const s = useThemedStyles(() => CloudShareModalStyles());
  const { t } = useLocale();
  useSecureScreen();
  const { isPremium } = usePremium();

  const [ttl, setTtl] = useState<TTL>("24h");
  const [maxViews, setMaxViews] = useState<MaxViews>(0);
  const [isPublic, setIsPublic] = useState(false);

  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{url: string;pin?: string;} | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedPin, setCopiedPin] = useState(false);

  const handleCreate = async () => {
    try {
      setLoading(true);
      const { payload, shareKey, pin, id, pinHash } = createCloudSharePayload(file, isPublic, masterKeyHex, walletAddress);

      const expiresAt = ttl === "evergreen" ? 0 : Date.now() + (ttl === "1h" ? 3600000 : ttl === "24h" ? 86400000 : 7 * 86400000);

      const response = await fetch(`${API_BASE}/api/cloud-share`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id,
          blob: payload,
          expiresAt,
          maxViews,
          pinHash,
          isPublic
        })
      });

      if (!response.ok) {
        const text = await response.text();
        throw new Error(`HTTP ${response.status}: ${text}`);
      }

      const url = isPublic ?
      `${SHARE_BASE_PUBLIC}/s/${id}#${shareKey}` :
      `${SHARE_BASE_PRIVATE}/share/${id}#${shareKey}`;

      setResult({ url, pin });
    } catch (e) {
      logger.error(e);
      Alert.alert(t("common.error"), e instanceof Error ? e.message : t("cloud.uploadError"));
    } finally {
      setLoading(false);
    }
  };

  const copyUrl = () => {if (!result) return;copyWithAutoClear(result.url);setCopiedLink(true);setTimeout(() => setCopiedLink(false), 2000);};
  const copyPin = () => {if (!result?.pin) return;copyWithAutoClear(result.pin);setCopiedPin(true);setTimeout(() => setCopiedPin(false), 2000);};

  const TTL_OPTS: {value: TTL;label: string;}[] = [
  { value: "1h", label: "1h" },
  { value: "24h", label: "24h" },
  { value: "7d", label: "7j" },
  { value: "evergreen", label: "∞" }];

  const VIEWS_OPTS: {value: MaxViews;label: string;}[] = [
  { value: 0, label: "∞" },
  { value: 1, label: "1" },
  { value: 5, label: "5" },
  { value: 10, label: "10" }];


  const shareNative = async () => {
    if (!result) return;
    let msg = `VaultKeepR Cloud\n\n${t("share.linkReady") || "Lien de partage"} : ${result.url}`;
    if (result.pin) {
      msg += `\n\n${t("share.pinLabel") || "PIN"} : ${result.pin}`;
    }
    await RNShare.share({ message: msg });
  };

  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={s.safe} edges={["top"]}>
        <View style={s.header}>
          <TouchableOpacity onPress={onClose} style={s.backBtn} activeOpacity={0.7}>
            <IconChevronLeft size={20} color={C.textMuted} />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={s.headerTitle}>{t("cloud.shareFile")}</Text>
            <Text style={s.headerSub}>{file.fileName}</Text>
          </View>
        </View>

        {result ?
        <ScrollView style={{ flex: 1 }} contentContainerStyle={s.scroll}>
            <View style={s.successBadge}>
              <Text style={s.successTitle}>{t("share.successTitle") || "Share created!"}</Text>
              <Text style={s.successSub}>{t("share.decryptedZkSub") || "Encrypted · Zero-Knowledge"}</Text>
            </View>

            {}
            <View style={s.card}>
              <Text style={s.fieldLabel}>{t("share.linkReady") || "Lien de partage"}</Text>
              <View style={s.urlRow}>
                <Text style={s.urlText} numberOfLines={1}>{result.url}</Text>
                <TouchableOpacity onPress={copyUrl} style={[s.iconBtn, copiedLink && s.iconBtnSuccess]} activeOpacity={0.7}>
                  {copiedLink ? <IconCheck size={14} color="#10b981" /> : <IconCopy size={14} color={C.textMuted} />}
                </TouchableOpacity>
              </View>
            </View>

            {}
            {result.pin &&
          <View style={s.pinCard}>
                <Text style={s.pinTitle}>{t("share.pinLabel") || "PIN"}</Text>
                <View style={s.pinRow}>
                  {result.pin.split("").map((d, i) =>
              <View key={i} style={s.pinSlot}>
                      <Text style={s.pinDigit}>{d}</Text>
                    </View>
              )}
                  <TouchableOpacity onPress={copyPin} style={[s.iconBtn, copiedPin && s.iconBtnSuccess]} activeOpacity={0.7}>
                    {copiedPin ? <IconCheck size={14} color="#10b981" /> : <IconCopy size={14} color={C.textMuted} />}
                  </TouchableOpacity>
                </View>
                <Text style={s.pinHint}>{t("share.pinChannelHint") || "Send link and PIN separately"}</Text>
              </View>
          }

            <View style={s.zkHint}>
              <IconShield size={12} color={C.accent} />
              <Text style={s.zkHintText}>{t("share.zkHint") || "The server only sees an encrypted blob."}</Text>
            </View>

            <TouchableOpacity onPress={shareNative} style={s.primaryBtn} activeOpacity={0.8}>
              <Text style={s.primaryBtnText}>{t("share.shareViaNative")}</Text>
            </TouchableOpacity>

          </ScrollView> :

        <ScrollView style={{ flex: 1 }} contentContainerStyle={s.scroll}>
            <View style={s.zkBadge}>
              <IconShield size={13} color={C.accent} />
              <Text style={s.zkBadgeText}>{t("share.zkBadge") || "Encrypted · PIN · Zero-Knowledge"}</Text>
            </View>

            {}
            <Text style={s.sectionLabel}>{t("cloud.security")}</Text>
            <View style={s.securityRow}>
              <TouchableOpacity onPress={() => setIsPublic(false)} activeOpacity={0.75}
            style={[s.modeBtn, !isPublic && s.modeBtnActive]}>
                <IconLock size={16} color={!isPublic ? "#E36A64" : C.textMuted} />
                <Text style={[s.modeTitle, !isPublic && s.modeTitleActive]}>{t("cloud.modePrivate")}</Text>
                <Text style={s.modeSub}>{t("cloud.modePrivateSub")}</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => setIsPublic(true)} activeOpacity={0.75}
            style={[s.modeBtn, isPublic && s.modeBtnActive]}>
                <IconGlobe size={16} color={isPublic ? "#E36A64" : C.textMuted} />
                <Text style={[s.modeTitle, isPublic && s.modeTitleActive]}>{t("cloud.modePublic")}</Text>
                <Text style={s.modeSub}>{t("cloud.modePublicSub")}</Text>
              </TouchableOpacity>
            </View>

            {}
            <View style={s.labelRow}>
              <Text style={s.sectionLabel}>{t("share.expiration") || "Expiration"}</Text>
              {ttl === "evergreen" && !isPremium && <IconCrown size={12} color={C.accent} />}
            </View>
            <SegCtrl options={TTL_OPTS} value={ttl} onChange={(v) => {
            if (v === "evergreen" && !isPremium) {
              Alert.alert(t("cloud.premiumRequired"), t("share.premiumOnlyDesc"));
              return;
            }
            setTtl(v);
          }} />
            <View style={{ height: 18 }} />

            {}
            <Text style={s.sectionLabel}>{t("share.maxViewsLabel")}</Text>
            <SegCtrl options={VIEWS_OPTS} value={maxViews} onChange={(v) => setMaxViews(v as MaxViews)} />
            <View style={{ height: 24 }} />

            <TouchableOpacity onPress={handleCreate} disabled={loading} activeOpacity={0.85} style={[s.createBtn, loading && { opacity: 0.65 }]}>
              {loading ?
            <ActivityIndicator color="#fff" size="small" /> :
            <><IconLock size={16} color="#fff" /><Text style={s.createBtnText}>{t("share.generate") || "Generate secure link"}</Text></>
            }
            </TouchableOpacity>
          </ScrollView>
        }
      </SafeAreaView>
    </Modal>);

}

const CloudShareModalStyles = () => StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.surface },
  header: { flexDirection: "row", alignItems: "center", gap: 12, padding: 16, borderBottomWidth: 1, borderBottomColor: "rgba(255,255,255,0.06)" },
  backBtn: { width: 34, height: 34, borderRadius: 10, borderWidth: 1, borderColor: "rgba(255,255,255,0.08)", backgroundColor: "rgba(255,255,255,0.04)", alignItems: "center", justifyContent: "center" },
  headerTitle: { fontSize: 16, fontWeight: "700", color: C.text },
  headerSub: { fontSize: 11, color: C.textMuted, marginTop: 2 },
  scroll: { padding: 16, paddingBottom: 40 },

  zkBadge: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: "rgba(227,106,100,0.05)", borderWidth: 1, borderColor: "rgba(227,106,100,0.13)", borderRadius: 10, padding: 10, marginBottom: 18 },
  zkBadgeText: { fontSize: 11, color: C.textMuted },

  sectionLabel: { fontSize: 10, fontWeight: "700", letterSpacing: 1.2, textTransform: "uppercase", color: C.textMuted, marginBottom: 8 },
  labelRow: { flexDirection: "row", alignItems: "center", gap: 6 },

  securityRow: { flexDirection: "row", gap: 8, marginBottom: 18 },
  modeBtn: { flex: 1, backgroundColor: "rgba(255,255,255,0.03)", borderWidth: 1, borderColor: "rgba(255,255,255,0.08)", borderRadius: 12, padding: 12, alignItems: "center", gap: 4 },
  modeBtnActive: { backgroundColor: "rgba(227,106,100,0.15)", borderColor: "rgba(227,106,100,0.4)" },
  modeTitle: { fontSize: 13, fontWeight: "600", color: C.textMuted },
  modeTitleActive: { color: "#E36A64" },
  modeSub: { fontSize: 10, color: C.textMuted },

  createBtn: { backgroundColor: C.accent, borderRadius: 16, paddingVertical: 15, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  createBtnText: { color: "#fff", fontWeight: "700", fontSize: 16 },

  primaryBtn: { backgroundColor: C.accent, borderRadius: 12, paddingVertical: 14, alignItems: "center", justifyContent: "center" },
  primaryBtnText: { color: "#fff", fontWeight: "600", fontSize: 15 },

  successBadge: { backgroundColor: "rgba(16,185,129,0.08)", borderWidth: 1, borderColor: "rgba(16,185,129,0.22)", borderRadius: 14, padding: 14, marginBottom: 16 },
  successTitle: { fontSize: 15, fontWeight: "700", color: "#10b981" },
  successSub: { fontSize: 11, color: "rgba(16,185,129,0.55)", marginTop: 2 },
  card: { backgroundColor: "rgba(255,255,255,0.03)", borderWidth: 1, borderColor: "rgba(255,255,255,0.07)", borderRadius: 14, padding: 14, marginBottom: 14 },
  fieldLabel: { fontSize: 10, fontWeight: "700", letterSpacing: 1, textTransform: "uppercase", color: C.textMuted, marginBottom: 8 },
  urlRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  urlText: { flex: 1, fontSize: 11, color: C.textMuted, fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace" },
  iconBtn: { width: 34, height: 34, borderRadius: 9, borderWidth: 1, borderColor: "rgba(255,255,255,0.1)", backgroundColor: "rgba(255,255,255,0.05)", alignItems: "center", justifyContent: "center" },
  iconBtnSuccess: { borderColor: "rgba(16,185,129,0.35)", backgroundColor: "rgba(16,185,129,0.08)" },
  pinCard: { backgroundColor: "rgba(245,158,11,0.06)", borderWidth: 1, borderColor: "rgba(245,158,11,0.2)", borderRadius: 14, padding: 16, marginBottom: 14, alignItems: "center" },
  pinTitle: { fontSize: 10, fontWeight: "700", letterSpacing: 1, textTransform: "uppercase", color: "rgba(245,158,11,0.6)", marginBottom: 10 },
  pinRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  pinSlot: { width: 34, height: 44, borderRadius: 9, backgroundColor: "rgba(245,158,11,0.1)", borderWidth: 1, borderColor: "rgba(245,158,11,0.28)", alignItems: "center", justifyContent: "center" },
  pinDigit: { fontSize: 20, fontWeight: "800", color: "#f59e0b", fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace" },
  pinHint: { fontSize: 10, color: "rgba(245,158,11,0.4)", marginTop: 10, textAlign: "center" },
  zkHint: { flexDirection: "row", alignItems: "flex-start", gap: 8, backgroundColor: "rgba(255,255,255,0.02)", borderWidth: 1, borderColor: "rgba(255,255,255,0.05)", borderRadius: 10, padding: 10, marginBottom: 16 },
  zkHintText: { flex: 1, fontSize: 11, color: C.textMuted, lineHeight: 16 }
});