import React, { useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  Alert,
  ActivityIndicator,
  Share,
  Platform } from
"react-native";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import { useVault } from "../context/VaultContext";
import { useLocale } from "../context/LocaleContext";
import {
  exportEncryptedVault,
  encryptPgpContent,
  createExportPayload,
  type Vault } from
"@vaultkeepr/core";
import { getStoredSecretKey } from "../storage/secretKeyStorage";
import { showSafeError } from "../lib/showSafeError";
import { C, R, useThemedStyles } from "../theme";
import { IconCloud, IconFileText, IconLock, IconKey } from "./Icons";

export function ExportSection() {
  const s = useThemedStyles(() => ExportStyles());
  const { vault } = useVault();
  const { t } = useLocale();
  const [busy, setBusy] = useState(false);
  const [exportPassword, setExportPassword] = useState("");
  const [showPasswordInput, setShowPasswordInput] = useState<
    "encrypted" | "pgp" | null>(
    null);

  if (!vault) return null;

  const shareContent = async (content: string, filename: string) => {
    try {

      const tempUri = `${FileSystem.cacheDirectory}${filename}`;
      await FileSystem.writeAsStringAsync(tempUri, content, {
        encoding: FileSystem.EncodingType.UTF8
      });
      const canShare = await Sharing.isAvailableAsync();
      if (canShare) {
        const mimeType = filename.endsWith(".asc") ?
        "application/pgp-encrypted" :
        "application/json";
        await Sharing.shareAsync(tempUri, {
          mimeType,
          dialogTitle: filename,
          UTI: filename.endsWith(".asc") ? "public.data" : "public.json"
        });
      } else {

        await Share.share({ message: content, title: filename });
      }
    } catch (e) {
      if (e instanceof Error && e.message !== "User did not share") {
        showSafeError(e, t("common.error"), t("common.errorOccurred"), "export_share");
      }
    }
  };

  const handleExportPlain = async () => {
    if (!vault.entries.length) {
      Alert.alert(t("common.error"), t("common.importNoEntries"));
      return;
    }
    setBusy(true);
    try {
      const sk = (await getStoredSecretKey()) ?? undefined;
      const json = createExportPayload(vault, sk);
      const filename = `vaultkeepr-export-plain-${new Date().
      toISOString().
      slice(0, 10)}.json`;
      await shareContent(json, filename);
    } catch (e) {
      showSafeError(e, t("common.error"), t("common.errorOccurred"), "export_plain");
    } finally {
      setBusy(false);
    }
  };

  const handleExportEncrypted = async () => {
    const pwd = exportPassword.trim();
    if (!pwd) {
      Alert.alert(t("common.error"), t("vaultContext.masterPasswordPrompt"));
      return;
    }
    if (pwd.length < 8) {
      Alert.alert(t("common.error"), t("lock.passwordTooShort"));
      return;
    }
    setBusy(true);
    try {
      const sk = (await getStoredSecretKey()) ?? undefined;
      const encrypted = await exportEncryptedVault(vault, pwd, sk);
      const filename = `vaultkeepr-export-encrypted-${new Date().
      toISOString().
      slice(0, 10)}.json`;
      await shareContent(encrypted, filename);
      setShowPasswordInput(null);
      setExportPassword("");
    } catch (e) {
      showSafeError(e, t("common.error"), t("common.errorOccurred"), "export_encrypted");
    } finally {
      setBusy(false);
    }
  };

  const handleExportPgp = async () => {
    const passphrase = exportPassword.trim();
    if (!passphrase) {
      Alert.alert(t("common.error"), t("syncAlerts.enterPgpPassphrase"));
      return;
    }
    if (passphrase.length < 8) {
      Alert.alert(t("common.error"), t("lock.passwordTooShort"));
      return;
    }
    setBusy(true);
    try {
      const sk = (await getStoredSecretKey()) ?? undefined;
      const plaintext = createExportPayload(vault, sk);
      const encrypted = await encryptPgpContent(plaintext, passphrase);
      const filename = `vaultkeepr-export-pgp-${new Date().
      toISOString().
      slice(0, 10)}.asc`;
      await shareContent(encrypted, filename);
      setShowPasswordInput(null);
      setExportPassword("");
    } catch (e) {
      showSafeError(e, t("common.error"), t("common.errorOccurred"), "export_pgp");
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={s.section}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 4 }}>
        <IconCloud size={18} color={C.text} />
        <Text style={s.sectionTitle}>{t("header.export")}</Text>
      </View>
      <Text style={s.hint}>
        {vault.entries.length} {t("listScreen.entries")}
      </Text>

      {}
      <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap", marginBottom: showPasswordInput ? 10 : 0 }}>
        <TouchableOpacity
          style={[s.pill, { borderColor: "rgba(52,211,153,0.3)", backgroundColor: "rgba(52,211,153,0.08)" }]}
          onPress={handleExportPlain}
          disabled={busy}
          activeOpacity={0.7}>
          
          {busy && showPasswordInput === null ?
          <ActivityIndicator color={C.accent} size="small" /> :

          <>
              <IconFileText size={14} color={C.accent} />
              <Text style={[s.pillText, { color: C.accent }]}>JSON</Text>
            </>
          }
        </TouchableOpacity>

        <TouchableOpacity
          style={[
          s.pill,
          {
            borderColor: showPasswordInput === "encrypted" ? "rgba(99,102,241,0.5)" : "rgba(99,102,241,0.3)",
            backgroundColor: showPasswordInput === "encrypted" ? "rgba(99,102,241,0.15)" : "rgba(99,102,241,0.08)"
          }]
          }
          onPress={() => setShowPasswordInput(showPasswordInput === "encrypted" ? null : "encrypted")}
          activeOpacity={0.7}>
          
          <IconLock size={14} color={C.accent} />
          <Text style={[s.pillText, { color: C.accent }]}>{t("settings.exportEncrypted")}</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
          s.pill,
          {
            borderColor: showPasswordInput === "pgp" ? "rgba(227,106,100,0.5)" : "rgba(227,106,100,0.3)",
            backgroundColor: showPasswordInput === "pgp" ? "rgba(227,106,100,0.15)" : "rgba(227,106,100,0.08)"
          }]
          }
          onPress={() => setShowPasswordInput(showPasswordInput === "pgp" ? null : "pgp")}
          activeOpacity={0.7}>
          
          <IconKey size={14} color={C.accent} />
          <Text style={[s.pillText, { color: C.accent }]}>Encrypted (.asc)</Text>
        </TouchableOpacity>
      </View>

      {}
      {showPasswordInput &&
      <View style={s.passwordBlock}>
          <TextInput
          style={s.input}
          placeholder={
          showPasswordInput === "pgp" ?
          t("syncAlerts.enterPgpPassphrase") :
          t("vaultContext.masterPasswordPrompt")
          }
          placeholderTextColor={C.textMuted}
          value={exportPassword}
          onChangeText={setExportPassword}
          secureTextEntry
          autoCapitalize="none" />
        
          <TouchableOpacity
          style={[
          s.confirmBtn,
          {
            backgroundColor:
            C.accent
          }]
          }
          onPress={showPasswordInput === "pgp" ? handleExportPgp : handleExportEncrypted}
          disabled={busy}
          activeOpacity={0.85}>
          
            {busy ?
          <ActivityIndicator color="#fff" size="small" /> :

          <Text style={s.confirmBtnText}>{t("common.export")}</Text>
          }
          </TouchableOpacity>
        </View>
      }
    </View>);

}

const ExportStyles = () => StyleSheet.create({
  section: {
    marginBottom: 20,
    backgroundColor: C.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.border,
    padding: 16
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: "600",
    color: C.text,
    marginBottom: 4
  },
  hint: {
    fontSize: 12,
    color: C.textMuted,
    lineHeight: 17,
    marginBottom: 12
  },
  pill: {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 8,
    borderWidth: 1
  },
  pillText: {
    fontSize: 13,
    fontWeight: "500" as const
  },
  passwordBlock: {
    marginBottom: 10,
    paddingLeft: 8
  },
  input: {
    backgroundColor: C.surfaceHover,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: R.sm,
    padding: 10,
    fontSize: 14,
    color: C.text,
    marginBottom: 8
  },
  confirmBtn: {
    backgroundColor: C.accent,
    borderRadius: R.sm,
    paddingVertical: 10,
    alignItems: "center"
  },
  confirmBtnText: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "600"
  }
});