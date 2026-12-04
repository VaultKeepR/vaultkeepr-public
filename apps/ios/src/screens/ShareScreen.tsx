import React, { useState } from "react";
import {
  View, Text, StyleSheet, TouchableOpacity, Switch, TextInput,
  ActivityIndicator, Share as RNShare, ScrollView } from
"react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation, useRoute } from "@react-navigation/native";
import { VaultEntry, createSecureShare } from "@vaultkeepr/core";
import { KeyRound } from "lucide-react-native";
import { useLocale } from "../context/LocaleContext";
import { C, R, shadows, useThemedStyles } from "../theme";
import { IconChevronLeft, IconCheck, IconCopy, IconLock, IconShare, IconShield } from "../components/Icons";
import { copyWithAutoClear } from "../lib/secureClipboard";
import { useSecureScreen } from "../hooks/useSecureScreen";

const API_BASE = "https://app.vaultkeepr.xyz";
const SHARE_BASE = "https://secret.vaultkeepr.xyz";

type TTL = "1h" | "24h" | "7d";
type MaxViews = 0 | 1 | 5 | 10;


function SegmentedControl<T extends string | number>({
  options, value, onChange




}: {options: {value: T;label: string;sub: string;}[];value: T;onChange: (v: T) => void;}) {
  const seg = useThemedStyles(() => SegmentedControlStyles());
  return (
    <View style={seg.wrap}>
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <TouchableOpacity key={String(opt.value)} onPress={() => onChange(opt.value)}
          activeOpacity={0.75} style={[seg.btn, active && seg.btnActive]}>
            <Text style={[seg.label, active && seg.labelActive]}>{opt.label}</Text>
            <Text style={[seg.sub, active && seg.subActive]}>{opt.sub}</Text>
          </TouchableOpacity>);

      })}
    </View>);

}

const SegmentedControlStyles = () => StyleSheet.create({
  wrap: {
    flexDirection: "row", backgroundColor: "rgba(0,0,0,0.35)",
    borderRadius: 14, padding: 3, borderWidth: 1, borderColor: "rgba(255,255,255,0.05)", gap: 3
  },
  btn: { flex: 1, alignItems: "center", paddingVertical: 8, borderRadius: 11 },
  btnActive: {
    backgroundColor: "rgba(227,106,100,0.18)",
    shadowColor: "#000", shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3, shadowRadius: 4, elevation: 2
  },
  label: { fontSize: 14, fontWeight: "600", color: C.textMuted },
  labelActive: { color: C.accent },
  sub: { fontSize: 9, color: "rgba(255,255,255,0.25)", marginTop: 1, fontWeight: "500" },
  subActive: { color: "rgba(227,106,100,0.6)" }
});


function SectionLabel({ label }: {label: string;}) {
  return (
    <Text style={{
      fontSize: 10, fontWeight: "700", letterSpacing: 1.2,
      textTransform: "uppercase", color: C.textMuted, marginBottom: 8
    }}>
      {label}
    </Text>);

}


function PinDisplay({ pin, onCopy, copied, channelHint, pinLabelText

}: {pin: string;onCopy: () => void;copied: boolean;channelHint: string;pinLabelText: string;}) {
  const p = useThemedStyles(() => PinDisplayStyles());
  return (
    <View style={p.wrap}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 14 }}>
        <KeyRound size={14} color="rgba(245,158,11,0.65)" />
        <Text style={p.title}>{pinLabelText}</Text>
      </View>
      <View style={p.row}>
        <View style={p.digits}>
          {pin.split("").map((digit, i) =>
          <View key={i} style={p.digit}>
              <Text style={p.digitText}>{digit}</Text>
            </View>
          )}
        </View>
        <TouchableOpacity onPress={onCopy} style={p.copyBtn} activeOpacity={0.7}>
          {copied ? <IconCheck size={16} color="#10b981" /> : <IconCopy size={16} color={C.textMuted} />}
        </TouchableOpacity>
      </View>
      <Text style={p.hint}>{channelHint}</Text>
    </View>);

}
const PinDisplayStyles = () => StyleSheet.create({
  wrap: {
    backgroundColor: "rgba(245,158,11,0.07)", borderWidth: 1,
    borderColor: "rgba(245,158,11,0.22)", borderRadius: 16, padding: 16, alignItems: "center"
  },
  title: { fontSize: 10, fontWeight: "700", letterSpacing: 0.8, textTransform: "uppercase", color: "rgba(245,158,11,0.65)", marginBottom: 14 },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  digits: { flexDirection: "row", gap: 6 },
  digit: {
    width: 32, height: 40, borderRadius: 8,
    backgroundColor: "rgba(245,158,11,0.1)", borderWidth: 1, borderColor: "rgba(245,158,11,0.28)",
    alignItems: "center", justifyContent: "center"
  },
  digitText: { fontSize: 20, fontWeight: "800", fontFamily: "Menlo", color: "#f59e0b" },
  copyBtn: {
    width: 36, height: 36, borderRadius: 10, backgroundColor: "rgba(245,158,11,0.1)",
    borderWidth: 1, borderColor: "rgba(245,158,11,0.25)", alignItems: "center", justifyContent: "center"
  },
  hint: { fontSize: 11, color: "rgba(245,158,11,0.4)", textAlign: "center", marginTop: 12, lineHeight: 16 }
});


function FieldCopyRow({ label, value }: {label: string;value: string;}) {
  const f = useThemedStyles(() => FieldCopyRowStyles());
  const [copied, setCopied] = useState(false);
  useSecureScreen();
  const onCopy = () => {
    copyWithAutoClear(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <View style={f.box}>
      <Text style={f.label}>{label}</Text>
      <View style={f.row}>
        <Text style={f.value} numberOfLines={3}>{value}</Text>
        <TouchableOpacity onPress={onCopy} style={f.btn} activeOpacity={0.7}>
          {copied ? <IconCheck size={16} color="#10b981" /> : <IconCopy size={16} color={C.textMuted} />}
        </TouchableOpacity>
      </View>
    </View>);

}
const FieldCopyRowStyles = () => StyleSheet.create({
  box: { marginBottom: 14 },
  label: { fontSize: 10, fontWeight: "700", letterSpacing: 1, textTransform: "uppercase", color: C.textMuted, marginBottom: 6 },
  row: {
    flexDirection: "row", alignItems: "center", backgroundColor: C.bgSubtle,
    borderRadius: 12, borderWidth: 1, borderColor: C.border,
    paddingLeft: 12, paddingRight: 6, paddingVertical: 4
  },
  value: { flex: 1, color: C.text, fontSize: 14, paddingVertical: 8 },
  btn: { width: 34, height: 34, borderRadius: 8, alignItems: "center", justifyContent: "center" }
});




export function ShareScreen() {
  const s = useThemedStyles(() => ShareStyles());
  const { t } = useLocale();
  const navigation = useNavigation();
  const route = useRoute<any>();
  const entry = route.params?.entry as VaultEntry;

  const TTL_OPTS: {value: TTL;label: string;sub: string;}[] = [
  { value: "1h", label: t("share.ttl1h"), sub: t("share.ttlEphemeral") },
  { value: "24h", label: t("share.ttl24h"), sub: t("share.ttlStandard") },
  { value: "7d", label: t("share.ttl7d"), sub: t("share.ttlLongTerm") }];

  const VIEWS_OPTS: {value: MaxViews;label: string;sub: string;}[] = [
  { value: 0, label: t("share.unlimited"), sub: "" },
  { value: 1, label: "1", sub: "" },
  { value: 5, label: "5", sub: "" },
  { value: 10, label: "10", sub: "" }];


  const [ttl, setTtl] = useState<TTL>("24h");
  const [maxViews, setMaxViews] = useState<MaxViews>(0);
  const [includeTotp, setIncludeTotp] = useState(false);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shareResult, setShareResult] = useState<{url: string;pin: string;} | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedPin, setCopiedPin] = useState(false);

  const goBack = () => navigation.goBack();

  const handleCreateShare = async () => {
    if (!entry) return;
    try {
      setLoading(true);
      setError(null);

      const type = entry.folder === "notes" ? "note" : "credentials";
      const payload: Parameters<typeof createSecureShare>[0] = {
        type,
        ...(type === "credentials" ?
        { username: entry.username, password: entry.password, url: entry.url, totpSecret: includeTotp ? entry.totpSecret : undefined } :
        { noteTitle: entry.url, noteContent: entry.notes }),
        message: message || undefined
      };

      const result = createSecureShare(payload);
      const expiresAt = Date.now() + (ttl === "1h" ? 3_600_000 : ttl === "24h" ? 86_400_000 : 7 * 86_400_000);

      const res = await fetch(`${API_BASE}/api/share`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "User-Agent": "VaultKeepR/iOS" },
        body: JSON.stringify({ id: result.shareId, blob: result.encryptedBlob, expiresAt, maxViews, pinHash: result.apiPinHash })
      });

      if (!res.ok) throw new Error(t("common.error"));
      setShareResult({ url: `${SHARE_BASE}/share/${result.shareId}#${result.privateKeyHex}`, pin: result.pin });
    } catch (err: any) {
      setError(err.message || t("common.error"));
    } finally {
      setLoading(false);
    }
  };

  const shareNative = async () => {
    if (!shareResult) return;
    try {
      await RNShare.share({ message: `VaultKeepR — ${t("share.title")}\n\n${t("share.linkReady")} : ${shareResult.url}\n\n${t("share.pinLabel")} : ${shareResult.pin}\n\n${t("share.pinChannelHint")}.` });
    } catch (e) {}
  };

  const copyUrl = () => {
    if (!shareResult) return;
    copyWithAutoClear(shareResult.url);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  if (!entry) {
    return (
      <SafeAreaView style={s.container} edges={["top", "left", "right"]}>
        <View style={s.navBar}>
          <TouchableOpacity onPress={goBack} style={s.backBtn}>
            <IconChevronLeft size={22} /><Text style={s.backText}>{t("common.back")}</Text>
          </TouchableOpacity>
        </View>
        <View style={s.center}><Text style={s.textError}>{t("share.paramError")}</Text></View>
      </SafeAreaView>);

  }

  return (
    <SafeAreaView style={s.container} edges={["top", "left", "right"]}>
      <View style={s.navBar}>
        <TouchableOpacity onPress={goBack} style={s.backBtn} activeOpacity={0.7}>
          <IconChevronLeft size={22} /><Text style={s.backText}>{t("common.back")}</Text>
        </TouchableOpacity>
        <View style={s.navCenter}>
          <Text style={s.navTitle}>{t("share.createTitle")}</Text>
          <Text style={s.navSub}>Zero-Knowledge</Text>
        </View>
        <View style={s.backBtn} />
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={s.scroll}>
        {!shareResult ?
        <View style={{ gap: 20 }}>
            {}
            <View style={s.badge}>
              <IconShield size={14} color={C.accent} />
              <Text style={s.badgeText}>{t("share.zkBadge")}</Text>
            </View>

            <View>
              <SectionLabel label={t("share.expiration")} />
              <SegmentedControl options={TTL_OPTS} value={ttl} onChange={setTtl} />
            </View>

            <View>
              <SectionLabel label={t("share.maxViewsLabel")} />
              <SegmentedControl options={VIEWS_OPTS} value={maxViews} onChange={setMaxViews} />
            </View>

            {!!entry.totpSecret &&
          <View style={s.toggleRow}>
                <Text style={s.toggleLabel}>{t("share.includeTotp")}</Text>
                <Switch
              value={includeTotp} onValueChange={setIncludeTotp}
              trackColor={{ false: "rgba(255,255,255,0.1)", true: C.accent }}
              thumbColor="#fff" ios_backgroundColor="rgba(255,255,255,0.1)" />
            
              </View>
          }

            {}
            <View>
              <Text style={s.sectionLabel}>{t("share.messageLabel")}</Text>
              <TextInput
              style={s.messageInput}
              value={message}
              onChangeText={(v) => setMessage(v.slice(0, 300))}
              placeholder={t("share.messagePlaceholder")}
              placeholderTextColor={C.textMuted}
              multiline
              numberOfLines={3}
              maxLength={300} />
            
            </View>

            {error &&
          <View style={s.errorBox}><Text style={s.errorText}>{error}</Text></View>
          }

            <TouchableOpacity style={[s.primaryBtn, loading && s.primaryBtnDisabled]}
          onPress={handleCreateShare} disabled={loading} activeOpacity={0.82}>
              {loading ? <ActivityIndicator color="#fff" /> :
            <><IconShare size={18} color="#fff" /><Text style={s.primaryBtnText}>{t("share.generateLink")}</Text></>
            }
            </TouchableOpacity>
          </View> :

        <View style={{ gap: 14 }}>
            {}
            <View style={s.successBanner}>
              <View style={s.successIcon}><IconCheck size={18} color="#10b981" /></View>
              <View style={{ flex: 1 }}>
                <Text style={s.successTitle}>{t("share.successTitle")}</Text>
                <Text style={s.successSub}>{t("share.successSub")}</Text>
              </View>
            </View>

            {}
            <View style={s.urlCard}>
              <Text style={s.fieldLabel}>{t("share.linkReady")}</Text>
              <View style={s.urlRow}>
                <Text style={s.urlText} numberOfLines={2}>{shareResult.url}</Text>
                <TouchableOpacity onPress={copyUrl}
              style={[s.iconBtn, copiedLink && s.iconBtnSuccess]} activeOpacity={0.7}>
                  {copiedLink ? <IconCheck size={16} color="#10b981" /> : <IconCopy size={16} color={C.textMuted} />}
                </TouchableOpacity>
              </View>
            </View>

            <PinDisplay
            pin={shareResult.pin}
            onCopy={() => {copyWithAutoClear(shareResult.pin);setCopiedPin(true);setTimeout(() => setCopiedPin(false), 2000);}}
            copied={copiedPin}
            channelHint={t("share.pinChannelHint")}
            pinLabelText={t("share.pinLabel")} />
          

            <View style={s.zkHint}>
              <IconLock size={12} color={C.accent} />
              <Text style={s.zkHintText}>{t("share.zkHint")}</Text>
            </View>

            <TouchableOpacity style={s.secondaryBtn} onPress={shareNative} activeOpacity={0.8}>
              <IconShare size={18} color={C.text} />
              <Text style={s.secondaryBtnText}>{t("share.shareViaNative")}</Text>
            </TouchableOpacity>
          </View>
        }
      </ScrollView>
    </SafeAreaView>);

}

const ShareStyles = () => StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  textError: { color: C.destructive, fontSize: 16 },
  navBar: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    paddingHorizontal: 16, paddingVertical: 12,
    borderBottomWidth: 1, borderBottomColor: "rgba(255,255,255,0.05)"
  },
  backBtn: { flexDirection: "row", alignItems: "center", width: 80 },
  backText: { color: C.text, fontSize: 16, marginLeft: 4 },
  navCenter: { flex: 1, alignItems: "center" },
  navTitle: { color: C.text, fontSize: 15, fontWeight: "700" },
  navSub: { color: C.accent, fontSize: 10, fontWeight: "600", marginTop: 1, letterSpacing: 0.5 },
  scroll: { padding: 16, paddingBottom: 40 },
  badge: {
    flexDirection: "row", alignItems: "center", gap: 8,
    backgroundColor: "rgba(227,106,100,0.06)", borderWidth: 1,
    borderColor: "rgba(227,106,100,0.15)", borderRadius: 12, padding: 12
  },
  badgeText: { flex: 1, fontSize: 12, color: C.textMuted },
  toggleRow: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    backgroundColor: "rgba(255,255,255,0.02)", borderWidth: 1,
    borderColor: "rgba(255,255,255,0.06)", borderRadius: 14,
    paddingHorizontal: 16, paddingVertical: 12
  },
  toggleLabel: { fontSize: 14, color: C.text, fontWeight: "500" },
  errorBox: {
    backgroundColor: "rgba(239,68,68,0.08)", borderRadius: 12,
    borderWidth: 1, borderColor: "rgba(239,68,68,0.25)", padding: 12
  },
  errorText: { color: C.destructive, fontSize: 13, textAlign: "center" },
  primaryBtn: {
    flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "center",
    backgroundColor: C.accent, borderRadius: R.md, paddingVertical: 16, ...shadows.primaryBtn
  },
  primaryBtnDisabled: { opacity: 0.5 },
  primaryBtnText: { color: "#fff", fontSize: 16, fontWeight: "700" },
  successBanner: {
    flexDirection: "row", alignItems: "center", gap: 12,
    backgroundColor: "rgba(16,185,129,0.08)", borderWidth: 1,
    borderColor: "rgba(16,185,129,0.22)", borderRadius: 16, padding: 14
  },
  successIcon: {
    width: 36, height: 36, borderRadius: 10, backgroundColor: "rgba(16,185,129,0.12)",
    borderWidth: 1, borderColor: "rgba(16,185,129,0.28)", alignItems: "center", justifyContent: "center"
  },
  successTitle: { fontSize: 14, fontWeight: "700", color: "#10b981" },
  successSub: { fontSize: 11, color: "rgba(16,185,129,0.55)", marginTop: 2 },
  urlCard: {
    backgroundColor: "rgba(255,255,255,0.03)", borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)", borderRadius: 14, padding: 14
  },
  fieldLabel: { fontSize: 10, fontWeight: "700", letterSpacing: 1, textTransform: "uppercase", color: C.textMuted, marginBottom: 8 },
  urlRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  urlText: { flex: 1, fontSize: 11, color: C.textMuted, fontFamily: "Menlo" },
  iconBtn: {
    width: 34, height: 34, borderRadius: 9, borderWidth: 1,
    borderColor: "rgba(255,255,255,0.1)", backgroundColor: "rgba(255,255,255,0.05)",
    alignItems: "center", justifyContent: "center"
  },
  iconBtnSuccess: { borderColor: "rgba(16,185,129,0.35)", backgroundColor: "rgba(16,185,129,0.08)" },
  zkHint: {
    flexDirection: "row", alignItems: "flex-start", gap: 8,
    backgroundColor: "rgba(255,255,255,0.02)", borderWidth: 1,
    borderColor: "rgba(255,255,255,0.05)", borderRadius: 10, padding: 10
  },
  zkHintText: { flex: 1, fontSize: 11, color: C.textMuted, lineHeight: 16 },
  secondaryBtn: {
    flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.05)", borderWidth: 1,
    borderColor: "rgba(255,255,255,0.1)", borderRadius: R.md, paddingVertical: 14
  },
  secondaryBtnText: { color: C.text, fontSize: 16, fontWeight: "600" },
  sectionLabel: {
    fontSize: 10, fontWeight: "700", letterSpacing: 1.2,
    textTransform: "uppercase" as const, color: C.textMuted, marginBottom: 8
  },
  messageInput: {
    backgroundColor: "rgba(0,0,0,0.3)",
    borderWidth: 1, borderColor: "rgba(255,255,255,0.08)",
    borderRadius: 12, color: C.text, fontSize: 13,
    padding: 12, minHeight: 72, textAlignVertical: "top" as const
  }
});