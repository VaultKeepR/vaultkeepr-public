import React, { useState, useEffect } from "react";
import {
  View, Text, StyleSheet, TouchableOpacity, TextInput,
  ActivityIndicator, ScrollView } from
"react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation, useRoute } from "@react-navigation/native";
import { decryptSecureShare, SharePayload, computeApiPinHash } from "@vaultkeepr/core";
import { useLocale } from "../context/LocaleContext";
import { C, R, shadows, useThemedStyles } from "../theme";
import { IconChevronLeft, IconCheck, IconCopy, IconLock, IconShield } from "../components/Icons";
import { copyWithAutoClear } from "../lib/secureClipboard";
import { useSecureScreen } from "../hooks/useSecureScreen";

const API_BASE = "https://app.vaultkeepr.xyz";


function FieldCopyRow({ label, value, mono }: {label: string;value: string;mono?: boolean;}) {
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
        <Text style={[f.value, mono && f.mono]} numberOfLines={3}>{value}</Text>
        <TouchableOpacity onPress={onCopy} style={[f.btn, copied && f.btnOk]} activeOpacity={0.7}>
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
  value: { flex: 1, color: C.text, fontSize: 14, paddingVertical: 8, lineHeight: 20 },
  mono: { fontFamily: "Menlo", fontSize: 13 },
  btn: {
    width: 34, height: 34, borderRadius: 9, borderWidth: 1,
    borderColor: "rgba(255,255,255,0.1)", backgroundColor: "rgba(255,255,255,0.05)",
    alignItems: "center", justifyContent: "center"
  },
  btnOk: { borderColor: "rgba(16,185,129,0.35)", backgroundColor: "rgba(16,185,129,0.08)" }
});


function PinSlots({ pin }: {pin: string;}) {
  const pinSlot = useThemedStyles(() => PinSlotsStyles());
  return (
    <View style={{ flexDirection: "row", gap: 8, justifyContent: "center" }}>
      {Array.from({ length: 6 }).map((_, i) => {
        const filled = i < pin.length;
        return (
          <View key={i} style={[pinSlot.box, filled && pinSlot.boxFilled]}>
            <Text style={pinSlot.char}>{filled ? "•" : ""}</Text>
          </View>);

      })}
    </View>);

}
const PinSlotsStyles = () => StyleSheet.create({
  box: {
    width: 40, height: 50, borderRadius: 12, borderWidth: 1.5,
    borderColor: "rgba(255,255,255,0.08)", backgroundColor: "rgba(255,255,255,0.03)",
    alignItems: "center", justifyContent: "center"
  },
  boxFilled: { borderColor: "rgba(227,106,100,0.45)", backgroundColor: "rgba(227,106,100,0.08)" },
  char: { fontSize: 24, color: C.accent, fontWeight: "700" }
});




export function ReceiveShareScreen() {
  const s = useThemedStyles(() => ReceiveShareStyles());
  const { t } = useLocale();
  const navigation = useNavigation();
  const route = useRoute<any>();
  const { shareId, publicKeyHex } = route.params || {};

  const [pin, setPin] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [payload, setPayload] = useState<SharePayload | null>(null);
  const [autoClearSeconds, setAutoClearSeconds] = useState<number | null>(null);

  const goBack = () => navigation.goBack();

  useEffect(() => {
    if (autoClearSeconds === null) return;
    if (autoClearSeconds <= 0) {
      setPayload(null);
      setPin("");
      setError(t("share.autoDestructed"));
      return;
    }
    const id = setTimeout(() => setAutoClearSeconds((s) => s ? s - 1 : 0), 1000);
    return () => clearTimeout(id);
  }, [autoClearSeconds, t]);

  const handleDecrypt = async () => {
    if (!pin || pin.length !== 6 || !publicKeyHex || !shareId) return;
    try {
      setLoading(true);
      setError(null);

      const apiPinHash = computeApiPinHash(pin, publicKeyHex);
      const res = await fetch(`${API_BASE}/api/share/${shareId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pinHash: apiPinHash })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t("share.receiveInvalidPin"));

      const decoded = decryptSecureShare(data.blob, publicKeyHex, pin);
      setPayload(decoded);
      setAutoClearSeconds(60);
    } catch (err: any) {
      setError(err.message || t("share.receiveInvalidPin"));
    } finally {
      setLoading(false);
    }
  };

  const canDecrypt = pin.length === 6 && !loading;

  return (
    <SafeAreaView style={s.container} edges={["top", "left", "right"]}>
      <View style={s.navBar}>
        <TouchableOpacity onPress={goBack} style={s.backBtn} activeOpacity={0.7}>
          <IconChevronLeft size={22} /><Text style={s.backText}>{t("common.back")}</Text>
        </TouchableOpacity>
        <View style={s.navCenter}>
          <Text style={s.navTitle}>{t("share.receiveTitle")}</Text>
          <Text style={s.navSub}>Zero-Knowledge</Text>
        </View>
        <View style={s.backBtn} />
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
        {!payload ?
        <View style={{ gap: 20 }}>
            {}
            <View style={s.hero}>
              <View style={s.heroIcon}><IconLock size={32} color={C.accent} /></View>
              <Text style={s.heroTitle}>{t("share.hasPinQuestion")}</Text>
              <Text style={s.heroSub}>{t("share.hasPinBody")}</Text>
            </View>

            {}
            <View style={s.badge}>
              <IconShield size={13} color={C.accent} />
              <Text style={s.badgeText}>{t("share.zkBadge")}</Text>
            </View>

            {}
            <View>
              <PinSlots pin={pin} />
              <TextInput
              style={s.hiddenInput}
              keyboardType="number-pad"
              value={pin}
              onChangeText={(v) => setPin(v.replace(/[^0-9]/g, "").slice(0, 6))}
              caretHidden
              autoFocus />
            
            </View>

            {error && <View style={s.errorBox}><Text style={s.errorText}>{error}</Text></View>}

            <TouchableOpacity
            style={[s.primaryBtn, !canDecrypt && s.primaryBtnDisabled]}
            onPress={handleDecrypt} disabled={!canDecrypt} activeOpacity={0.82}>
              {loading ? <ActivityIndicator color="#fff" /> :
            <><IconLock size={18} color="#fff" /><Text style={s.primaryBtnText}>{t("share.decryptContent")}</Text></>
            }
            </TouchableOpacity>
          </View> :

        <View style={{ gap: 14 }}>
            {}
            <View style={s.successRow}>
              <View style={s.successIconBox}><IconCheck size={18} color="#10b981" /></View>
              <View style={{ flex: 1 }}>
                <Text style={s.successTitle}>{t("share.decryptedSuccess")}</Text>
                <Text style={s.successSub}>{t("share.decryptedZkSub")}</Text>
              </View>
              {autoClearSeconds !== null &&
            <View style={s.timerBadge}>
                  <Text style={s.timerText}>{autoClearSeconds}s</Text>
                </View>
            }
            </View>

            {}
            <View style={s.payloadCard}>
              {payload.type === "credentials" &&
            <>
                  {payload.url && <FieldCopyRow label="URL" value={payload.url} />}
                  {payload.username && <FieldCopyRow label={t("share.fieldUsername")} value={payload.username} />}
                  {payload.password && <FieldCopyRow label={t("common.password")} value={payload.password} mono />}
                  {payload.totpSecret && <FieldCopyRow label="TOTP Secret" value={payload.totpSecret} mono />}
                </>
            }
              {payload.type === "note" &&
            <>
                  {payload.noteTitle && <Text style={s.noteTitle}>{payload.noteTitle}</Text>}
                  <FieldCopyRow label={t("share.noteLabel")} value={payload.noteContent || ""} mono />
                </>
            }
            </View>

            {}
            <View style={s.zkHint}>
              <IconLock size={12} color={C.accent} />
              <Text style={s.zkHintText}>{t("share.decryptedZkHint")}</Text>
            </View>
          </View>
        }
      </ScrollView>
    </SafeAreaView>);

}

const ReceiveShareStyles = () => StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg },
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
  hero: { alignItems: "center", paddingVertical: 8 },
  heroIcon: {
    width: 72, height: 72, borderRadius: 36, backgroundColor: "rgba(227,106,100,0.1)",
    borderWidth: 1, borderColor: "rgba(227,106,100,0.2)", alignItems: "center",
    justifyContent: "center", marginBottom: 16
  },
  heroTitle: { color: C.text, fontSize: 20, fontWeight: "700", textAlign: "center", marginBottom: 8 },
  heroSub: { color: C.textMuted, fontSize: 14, textAlign: "center", lineHeight: 20 },
  badge: {
    flexDirection: "row", alignItems: "center", gap: 8,
    backgroundColor: "rgba(227,106,100,0.06)", borderWidth: 1,
    borderColor: "rgba(227,106,100,0.15)", borderRadius: 12, padding: 12
  },
  badgeText: { flex: 1, fontSize: 12, color: C.textMuted },
  hiddenInput: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, opacity: 0, fontSize: 32 },
  errorBox: {
    backgroundColor: "rgba(239,68,68,0.08)", borderRadius: 12,
    borderWidth: 1, borderColor: "rgba(239,68,68,0.25)", padding: 12
  },
  errorText: { color: C.destructive, fontSize: 13, textAlign: "center" },
  primaryBtn: {
    flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "center",
    backgroundColor: C.accent, borderRadius: R.md, paddingVertical: 16, ...shadows.primaryBtn
  },
  primaryBtnDisabled: { opacity: 0.4 },
  primaryBtnText: { color: "#fff", fontSize: 16, fontWeight: "700" },
  successRow: {
    flexDirection: "row", alignItems: "center", gap: 12,
    backgroundColor: "rgba(16,185,129,0.07)", borderWidth: 1,
    borderColor: "rgba(16,185,129,0.2)", borderRadius: 16, padding: 14
  },
  successIconBox: {
    width: 36, height: 36, borderRadius: 10, backgroundColor: "rgba(16,185,129,0.12)",
    borderWidth: 1, borderColor: "rgba(16,185,129,0.25)", alignItems: "center", justifyContent: "center"
  },
  successTitle: { fontSize: 14, fontWeight: "700", color: "#10b981" },
  successSub: { fontSize: 11, color: "rgba(16,185,129,0.55)", marginTop: 2 },
  timerBadge: {
    backgroundColor: "rgba(245,158,11,0.1)", borderWidth: 1,
    borderColor: "rgba(245,158,11,0.3)", borderRadius: 10, paddingHorizontal: 10, paddingVertical: 4
  },
  timerText: { color: "#f59e0b", fontSize: 12, fontWeight: "700" },
  payloadCard: {
    backgroundColor: "rgba(255,255,255,0.03)", borderWidth: 1,
    borderColor: "rgba(255,255,255,0.07)", borderRadius: 16, padding: 16
  },
  noteTitle: { color: C.text, fontSize: 17, fontWeight: "700", marginBottom: 14 },
  zkHint: {
    flexDirection: "row", alignItems: "flex-start", gap: 8,
    backgroundColor: "rgba(255,255,255,0.02)", borderWidth: 1,
    borderColor: "rgba(255,255,255,0.05)", borderRadius: 10, padding: 10
  },
  zkHintText: { flex: 1, fontSize: 11, color: C.textMuted, lineHeight: 16 }
});