import { logger } from "@vaultkeepr/logger";
import React, { useState, useRef } from "react";
import {
  View, Text, StyleSheet, TouchableOpacity, TextInput,
  ActivityIndicator, ScrollView, Alert, Platform } from
"react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";
import { createSecureShare } from "@vaultkeepr/core";
import { showSafeError } from "../lib/showSafeError";
import { useLocale } from "../context/LocaleContext";
import { usePremium } from "../context/PremiumContext";
import { C, R, shadows, useThemedStyles } from "../theme";
import { IconChevronLeft, IconCheck, IconCopy, IconLock, IconShield, IconCrown, IconLink, IconFileText, IconArchive, IconEye } from "../components/Icons";
import { copyWithAutoClear } from "../lib/secureClipboard";
import { useSecureScreen } from "../hooks/useSecureScreen";

const API_BASE = "https://app.vaultkeepr.xyz";
const SHARE_BASE = "https://secret.vaultkeepr.xyz";
const MAX_FILE_BYTES = 50 * 1024 * 1024;

type Tab = "link" | "note" | "file";
type TTL = "1h" | "24h" | "7d";
type MaxViews = 0 | 1 | 5 | 10;


function SegCtrl<T extends string | number>({
  options, value, onChange




}: {options: {value: T;label: string;}[];value: T;onChange: (v: T) => void;}) {
  return (
    <View style={seg.wrap}>
      {options.map((o) => {
        const a = o.value === value;
        return (
          <TouchableOpacity key={String(o.value)} onPress={() => onChange(o.value)}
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


export function QuickShareScreen() {
  const s = useThemedStyles(() => QuickShareStyles());
  const navigation = useNavigation();
  const { t } = useLocale();
  useSecureScreen();
  const { isPremium } = usePremium();

  const [tab, setTab] = useState<Tab>("link");
  const [linkUrl, setLinkUrl] = useState("");
  const [linkTitle, setLinkTitle] = useState("");
  const [noteTitle, setNoteTitle] = useState("");
  const [noteContent, setNoteContent] = useState("");
  const [message, setMessage] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);
  const [fileB64, setFileB64] = useState<string | null>(null);
  const [fileMime, setFileMime] = useState<string | null>(null);
  const [fileSize, setFileSize] = useState<number | null>(null);
  const [ttl, setTtl] = useState<TTL>("24h");
  const [maxViews, setMaxViews] = useState<MaxViews>(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{url: string;pin: string;} | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedPin, setCopiedPin] = useState(false);

  const pickFile = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true });
      if (res.canceled || !res.assets?.[0]) return;
      const asset = res.assets[0];
      if (asset.size && asset.size > MAX_FILE_BYTES) {
        Alert.alert(t("share.fileTooLarge") || "File too large", t("share.fileMaxSize") || "50 MB max.");
        return;
      }

      const uri = decodeURIComponent(asset.uri);
      const base64 = await FileSystem.readAsStringAsync(uri, {
        encoding: "base64"
      });
      setFileName(asset.name);
      setFileMime(asset.mimeType || "application/octet-stream");
      setFileSize(asset.size || 0);
      setFileB64(base64);
    } catch (e: any) {
      logger.error("[QuickShare] pickFile error:", e);
      showSafeError(e, t("common.error"), t("common.errorOccurred"), "quickshare_pick");
    }
  };

  const handleCreate = async () => {
    try {
      setLoading(true);setError(null);
      let payload: Parameters<typeof createSecureShare>[0];

      if (tab === "link") {
        if (!linkUrl.trim()) {setError(t("share.linkRequired") || "URL required.");return;}
        payload = { type: "link", linkUrl: linkUrl.trim(), linkTitle: linkTitle.trim() || undefined, message: message.trim() || undefined };
      } else if (tab === "note") {
        if (!noteContent.trim()) {setError(t("share.noteRequired") || "Note is empty.");return;}
        payload = { type: "note", noteTitle: noteTitle.trim() || undefined, noteContent: noteContent.trim(), message: message.trim() || undefined };
      } else {
        if (!fileB64 || !fileName) {setError(t("share.fileRequired") || "Select a file.");return;}
        payload = { type: "file", fileName, fileMimeType: fileMime || "application/octet-stream", fileData: fileB64, fileSize: fileSize || 0, message: message.trim() || undefined };
      }

      const res = createSecureShare(payload);
      const expiresAt = Date.now() + (ttl === "1h" ? 3_600_000 : ttl === "24h" ? 86_400_000 : 7 * 86_400_000);

      const resp = await fetch(`${API_BASE}/api/share`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "User-Agent": "VaultKeepR/iOS" },
        body: JSON.stringify({ id: res.shareId, blob: res.encryptedBlob, expiresAt, maxViews, pinHash: res.apiPinHash })
      });
      if (!resp.ok) throw new Error(t("common.error"));
      setResult({ url: `${SHARE_BASE}/share/${res.shareId}#${res.privateKeyHex}`, pin: res.pin });
    } catch (e: any) {
      setError(e.message || t("common.error"));
    } finally {
      setLoading(false);
    }
  };

  const copyUrl = () => {if (!result) return;copyWithAutoClear(result.url);setCopiedLink(true);setTimeout(() => setCopiedLink(false), 2000);};
  const copyPin = () => {if (!result) return;copyWithAutoClear(result.pin);setCopiedPin(true);setTimeout(() => setCopiedPin(false), 2000);};

  const TTL_OPTS: {value: TTL;label: string;}[] = [
  { value: "1h", label: "1h" },
  { value: "24h", label: "24h" },
  { value: "7d", label: "7j" }];

  const VIEWS_OPTS: {value: MaxViews;label: string;}[] = [
  { value: 0, label: "∞" },
  { value: 1, label: "1" },
  { value: 5, label: "5" },
  { value: 10, label: "10" }];


  return (
    <SafeAreaView style={s.safe}>
      {}
      <View style={s.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={s.backBtn} activeOpacity={0.7}>
          <IconChevronLeft size={20} color={C.textMuted} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={s.headerTitle}>{t("share.quickShareTitle") || "Secure Share"}</Text>
          <Text style={s.headerSub}>Zero-Knowledge · Premium</Text>
        </View>
      </View>

      {}
      {!isPremium ?
      <View style={s.gateWrap}>
          <View style={s.gateIcon}>
            <IconCrown size={36} color={C.accent} />
          </View>
          <Text style={s.gateTitle}>{t("share.premiumOnly") || "Premium Feature"}</Text>
          <Text style={s.gateDesc}>{t("share.premiumOnlyDesc") || "Standalone sharing is reserved for Premium members."}</Text>
          <TouchableOpacity onPress={() => (navigation as any).navigate("Premium")} style={s.upgradeBtn} activeOpacity={0.85}>
            <Text style={s.upgradeBtnText}>{t("sync.subscribe") || "Go Premium"}</Text>
          </TouchableOpacity>
        </View> :
      result ? (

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

          {}
          <View style={s.zkHint}>
            <IconShield size={12} color={C.accent} />
            <Text style={s.zkHintText}>{t("share.zkHint") || "The server only sees an encrypted blob."}</Text>
          </View>

          <TouchableOpacity onPress={() => {setResult(null);setLinkUrl("");setNoteContent("");setFileB64(null);setFileName(null);setMessage("");}} style={s.secondaryBtn} activeOpacity={0.8}>
            <Text style={s.secondaryBtnText}>{t("share.createAnother") || "New share"}</Text>
          </TouchableOpacity>
        </ScrollView>) : (


      <ScrollView style={{ flex: 1 }} contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
          {}
          <View style={s.zkBadge}>
            <IconShield size={13} color={C.accent} />
            <Text style={s.zkBadgeText}>{t("share.zkBadge") || "Encrypted · PIN · Zero-Knowledge"}</Text>
          </View>

          {}
          <Text style={s.sectionLabel}>{t("share.contentType") || "TYPE DE CONTENU"}</Text>
          <View style={{ flexDirection: "row", gap: 8, marginBottom: 18 }}>
            {[
          { value: "link" as Tab, label: t("share.typeLink") || "Lien", icon: <IconLink size={14} color={tab === "link" ? "#E36A64" : "rgba(255,255,255,0.4)"} /> },
          { value: "note" as Tab, label: t("share.typeNote") || "Note", icon: <IconFileText size={14} color={tab === "note" ? "#E36A64" : "rgba(255,255,255,0.4)"} /> },
          { value: "file" as Tab, label: t("share.typeFile") || "Fichier", icon: <IconArchive size={14} color={tab === "file" ? "#E36A64" : "rgba(255,255,255,0.4)"} /> }].
          map((o) =>
          <TouchableOpacity key={o.value} onPress={() => setTab(o.value)} activeOpacity={0.75}
          style={[s.tabBtn, tab === o.value && s.tabBtnActive]}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  {o.icon}
                  <Text style={[s.tabLabel, tab === o.value && s.tabLabelActive]}>{o.label}</Text>
                </View>
              </TouchableOpacity>
          )}
          </View>

          {}
          {tab === "link" &&
        <View style={{ gap: 10, marginBottom: 18 }}>
              <TextInput value={linkUrl} onChangeText={setLinkUrl} placeholder="https://" placeholderTextColor={C.textMuted} style={s.input} keyboardType="url" autoCapitalize="none" autoCorrect={false} />
              <TextInput value={linkTitle} onChangeText={setLinkTitle} placeholder={t("share.linkTitlePlaceholder") || "Titre (optionnel)"} placeholderTextColor={C.textMuted} style={s.input} />
            </View>
        }
          {tab === "note" &&
        <View style={{ gap: 10, marginBottom: 18 }}>
              <TextInput value={noteTitle} onChangeText={setNoteTitle} placeholder={t("share.noteTitlePlaceholder") || "Titre (optionnel)"} placeholderTextColor={C.textMuted} style={s.input} />
              <TextInput value={noteContent} onChangeText={setNoteContent} placeholder={t("share.noteContentPlaceholder") || "Contenu de la note…"} placeholderTextColor={C.textMuted} style={[s.input, { minHeight: 100, textAlignVertical: "top" }]} multiline numberOfLines={5} />
            </View>
        }
          {tab === "file" &&
        <View style={{ marginBottom: 18 }}>
              <TouchableOpacity onPress={pickFile} activeOpacity={0.8}
          style={[s.fileDropzone, fileName && s.fileDropzoneActive]}>
                <View style={{ marginBottom: 8 }}><IconArchive size={28} color={C.textMuted} /></View>
                {fileName ?
            <Text style={{ fontSize: 13, fontWeight: "700", color: C.accent }}>{fileName}</Text> :
            <Text style={{ fontSize: 13, color: C.textMuted }}>{t("share.fileDropHint") || "Appuyer pour sélectionner — 50 Mo max"}</Text>
            }
                {fileSize && <Text style={{ fontSize: 11, color: C.textMuted, marginTop: 4 }}>{(fileSize / 1024 / 1024).toFixed(1)} Mo</Text>}
              </TouchableOpacity>
            </View>
        }

          {}
          <Text style={s.sectionLabel}>{t("share.messageLabel") || "MESSAGE PERSONNEL (OPTIONNEL)"}</Text>
          <TextInput
          value={message} onChangeText={(v) => setMessage(v.slice(0, 300))}
          placeholder={t("share.messagePlaceholder") || "Ajouter un message visible après déchiffrement..."}
          placeholderTextColor={C.textMuted}
          style={[s.input, { minHeight: 64, textAlignVertical: "top", marginBottom: 4 }]}
          multiline numberOfLines={3} />
        
          <Text style={{ fontSize: 10, color: C.textMuted, textAlign: "right", marginBottom: 18 }}>{message.length}/300</Text>

          {}
          <Text style={s.sectionLabel}>{t("share.expiration") || "EXPIRATION"}</Text>
          <SegCtrl options={TTL_OPTS} value={ttl} onChange={setTtl} />
          <View style={{ height: 14 }} />

          {}
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 8 }}>
            <IconEye size={12} color={C.textMuted} />
            <Text style={[s.sectionLabel, { marginBottom: 0 }]}>{t("share.maxViewsLabel") || "VUES MAX"}</Text>
          </View>
          <SegCtrl options={VIEWS_OPTS} value={maxViews} onChange={setMaxViews} />
          <View style={{ height: 18 }} />

          {error &&
        <View style={s.errorBox}>
              <Text style={s.errorText}>{error}</Text>
            </View>
        }

          <TouchableOpacity onPress={handleCreate} disabled={loading} activeOpacity={0.85} style={[s.createBtn, loading && { opacity: 0.65 }]}>
            {loading ?
          <ActivityIndicator color="#fff" size="small" /> :
          <><IconLock size={16} color="#fff" /><Text style={s.createBtnText}>{t("share.generate") || "Generate secure link"}</Text></>
          }
          </TouchableOpacity>
        </ScrollView>)
      }
    </SafeAreaView>);

}

const QuickShareStyles = () => StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.bg },
  header: { flexDirection: "row", alignItems: "center", gap: 12, padding: 16, borderBottomWidth: 1, borderBottomColor: "rgba(255,255,255,0.06)" },
  backBtn: { width: 34, height: 34, borderRadius: 10, borderWidth: 1, borderColor: "rgba(255,255,255,0.08)", backgroundColor: "rgba(255,255,255,0.04)", alignItems: "center", justifyContent: "center" },
  headerTitle: { fontSize: 16, fontWeight: "700", color: C.text },
  headerSub: { fontSize: 9, fontWeight: "700", letterSpacing: 1.2, textTransform: "uppercase", color: "rgba(227,106,100,0.65)", marginTop: 1 },
  scroll: { padding: 16, paddingBottom: 40 },


  gateWrap: { flex: 1, alignItems: "center", justifyContent: "center", padding: 32, gap: 16 },
  gateIcon: { width: 72, height: 72, borderRadius: 22, backgroundColor: "rgba(239,68,68,0.1)", borderWidth: 1, borderColor: "rgba(239,68,68,0.25)", alignItems: "center", justifyContent: "center" },
  gateTitle: { fontSize: 18, fontWeight: "800", color: C.text, textAlign: "center" },
  gateDesc: { fontSize: 13, color: C.textMuted, textAlign: "center", lineHeight: 20 },
  upgradeBtn: { backgroundColor: C.accent, borderRadius: 16, paddingVertical: 14, paddingHorizontal: 32, marginTop: 8 },
  upgradeBtnText: { color: "#fff", fontWeight: "700", fontSize: 15 },


  zkBadge: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: "rgba(227,106,100,0.05)", borderWidth: 1, borderColor: "rgba(227,106,100,0.13)", borderRadius: 10, padding: 10, marginBottom: 18 },
  zkBadgeText: { fontSize: 11, color: C.textMuted },


  tabBtn: { flex: 1, alignItems: "center", paddingVertical: 10, borderRadius: 12, borderWidth: 1, borderColor: "rgba(255,255,255,0.07)", backgroundColor: "rgba(255,255,255,0.03)" },
  tabBtnActive: { backgroundColor: "rgba(227,106,100,0.15)", borderColor: "rgba(227,106,100,0.4)" },
  tabLabel: { fontSize: 12, fontWeight: "500", color: "rgba(255,255,255,0.4)" },
  tabLabelActive: { color: "#E36A64", fontWeight: "700" },


  sectionLabel: { fontSize: 10, fontWeight: "700", letterSpacing: 1.2, textTransform: "uppercase", color: C.textMuted, marginBottom: 8 },
  input: { backgroundColor: "rgba(0,0,0,0.3)", borderWidth: 1, borderColor: "rgba(255,255,255,0.08)", borderRadius: 12, color: C.text, fontSize: 14, padding: 12 },


  fileDropzone: { borderWidth: 2, borderColor: "rgba(255,255,255,0.1)", borderStyle: "dashed", borderRadius: 16, padding: 28, alignItems: "center", backgroundColor: "rgba(255,255,255,0.02)" },
  fileDropzoneActive: { borderColor: "rgba(227,106,100,0.4)", backgroundColor: "rgba(227,106,100,0.04)" },


  errorBox: { backgroundColor: "rgba(239,68,68,0.08)", borderWidth: 1, borderColor: "rgba(239,68,68,0.25)", borderRadius: 10, padding: 12, marginBottom: 12 },
  errorText: { color: "#ef4444", fontSize: 12 },


  createBtn: { backgroundColor: C.accent, borderRadius: 16, paddingVertical: 15, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, ...shadows.card },
  createBtnText: { color: "#fff", fontWeight: "700", fontSize: 16 },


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
  zkHintText: { flex: 1, fontSize: 11, color: C.textMuted, lineHeight: 16 },
  secondaryBtn: { flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.05)", borderWidth: 1, borderColor: "rgba(255,255,255,0.1)", borderRadius: R.md, paddingVertical: 14 },
  secondaryBtnText: { color: C.text, fontSize: 15, fontWeight: "600" }
});