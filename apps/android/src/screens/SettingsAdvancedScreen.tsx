import React, { useState, useEffect } from "react";
import { View, Text, ScrollView, TouchableOpacity, ActivityIndicator, StyleSheet, Alert, TextInput, Platform, AppState } from "react-native";
import { useNavigation } from "@react-navigation/native";
import { SafeAreaView } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useVault } from "../context/VaultContext";
import { useLocale } from "../context/LocaleContext";
import { C, R, shadows, useTheme, useThemedStyles } from "../theme";
import { hapticLight, hapticSuccess } from "../lib/haptics";
import { IconChevronLeft, IconFolderOpen, IconAlertTriangle, IconGlobe } from "../components/Icons";
import * as DocumentPicker from "expo-document-picker";
import { becomeCredentialProvider, isAutofillActiveStatus, openAutofillSettings } from "../storage/autofillStorage";
import * as FileSystem from "expo-file-system/legacy";
import * as Clipboard from "expo-clipboard";
import { getPersonalNode, setPersonalNode, parsePersonalNodeConfig, testPersonalNode, type PersonalNodeConfig } from "../storage/personalNode";
import { useVaultGuard } from "../hooks/useVaultGuard";
import { useSecureScreen } from "../hooks/useSecureScreen";
import {
  importBitwardenJson,
  isBitwardenJson,
  importCsv,
  importFromPgp,
  import1PasswordPif,
  isOnePasswordPif,
  isEncryptedExport,
  isProtonPassExport,
  importProtonPassJson,
  importEncryptedVault,
  decryptPgpContent,
  createEmptyVault,
  mergeImportedEntries,
  type Vault } from
"@vaultkeepr/core";

export default function SettingsAdvancedScreen() {
  const s = useThemedStyles(() => SettingsAdvancedStyles());
  const { t, locale, setLocale } = useLocale();
  const { toggle: toggleTheme, isDark } = useTheme();
  useSecureScreen();
  const navigation = useNavigation();
  const { vault, setVault, resetApp, biometricEnabled } = useVault();
  useVaultGuard();

  const [importBusy, setImportBusy] = useState(false);
  const [pendingEncryptedText, setPendingEncryptedText] = useState<string | null>(null);
  const [pendingEncryptedType, setPendingEncryptedType] = useState<"vk" | "pgp" | null>(null);
  const [importPassword, setImportPassword] = useState("");
  const [autofillActive, setAutofillActive] = useState<boolean | null>(null);
  const GATEWAY_KEY = "vaultkeeper_ipfs_gateway";
  const [ipfsGateway, setIpfsGateway] = useState("");
  const [gatewaySaved, setGatewaySaved] = useState(false);

  // « Nœud IPFS perso » : empty = managed cloud (default). Free, not premium-gated.
  const [pnCfg, setPnCfg] = useState<PersonalNodeConfig>({ rpcUrl: "", token: "", gatewayUrl: "", ipnsName: "" });
  const [pnActive, setPnActive] = useState(false);
  const [pnTest, setPnTest] = useState<"idle" | "testing" | "ok" | "fail">("idle");
  const [pnPasteInvalid, setPnPasteInvalid] = useState(false);
  useEffect(() => {
    getPersonalNode().then((c) => {
      if (c) {
        setPnCfg({ rpcUrl: c.rpcUrl, token: c.token, gatewayUrl: c.gatewayUrl || "", ipnsName: c.ipnsName || "" });
        setPnActive(true);
      }
    });
  }, []);
  const handlePnPaste = async () => {
    setPnPasteInvalid(false);
    try {
      const c = parsePersonalNodeConfig(await Clipboard.getStringAsync());
      if (!c || !c.token) {
        setPnPasteInvalid(true);
        return;
      }
      setPnCfg((p) => ({ ...p, rpcUrl: c.rpcUrl, token: c.token, gatewayUrl: c.gatewayUrl || p.gatewayUrl }));
    } catch {
      setPnPasteInvalid(true);
    }
  };
  const handlePnTest = async () => {
    if (!pnCfg.rpcUrl || !pnCfg.token) return;
    setPnTest("testing");
    setPnTest((await testPersonalNode(pnCfg)) ? "ok" : "fail");
  };
  const handlePnSave = async () => {
    // Empty rpc/token = back to the managed cloud: the mode switch is the field being filled or not.
    if (!pnCfg.rpcUrl.trim() || !pnCfg.token.trim()) {
      await setPersonalNode(null);
      setPnActive(false);
      setPnTest("idle");
      Alert.alert(t("settings.personalNodeTitle"), t("settings.personalNodeSaved"));
      return;
    }
    await setPersonalNode(pnCfg);
    setPnActive(true);
    hapticSuccess();
    Alert.alert(t("settings.personalNodeTitle"), t("settings.personalNodeSaved"));
  };

  const checkAutofillStatus = () => {
    if (Platform.OS === "android") {
      isAutofillActiveStatus().then((active) => {
        if (active !== null) setAutofillActive(active);
      }).catch(() => {});
    }
  };

  useEffect(() => {
    AsyncStorage.getItem(GATEWAY_KEY).then((v) => {
      if (v) setIpfsGateway(v);
    });
    checkAutofillStatus();

    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") checkAutofillStatus();
    });
    return () => sub.remove();
  }, []);

  const handleSaveGateway = async () => {
    const url = ipfsGateway.trim().replace(/\/$/, "");
    setIpfsGateway(url);
    await AsyncStorage.setItem(GATEWAY_KEY, url);
    setGatewaySaved(true);
    setTimeout(() => setGatewaySaved(false), 2500);
    hapticSuccess();
  };

  const finishImport = (imported: Vault) => {
    if (vault) {
      const { entries: merged, stats } = mergeImportedEntries(vault.entries, imported.entries);
      setVault({ ...vault, entries: merged });
      hapticSuccess();
      const parts: string[] = [];
      if (stats.added > 0) parts.push(`${stats.added} ${t("vaultContext.importAdded")}`);
      if (stats.skipped > 0) parts.push(`${stats.skipped} ${t("vaultContext.importSkipped")}`);
      if (stats.enriched > 0) parts.push(`${stats.enriched} ${t("vaultContext.importEnriched")}`);
      const summary = parts.join(", ") || t("vaultContext.entriesImported").replace("{count}", String(imported.entries.length));
      Alert.alert(
        t("common.success"),
        biometricEnabled ? `${summary}\n\n${t("postImportReenroll.staysActiveBiometric")}` : summary
      );
    } else {
      setVault(imported);
      hapticSuccess();
      Alert.alert(t("common.success"), t("vaultContext.entriesImported").replace("{count}", String(imported.entries.length)));
    }
  };

  const handleImportDecryptConfirm = async () => {
    const pwd = importPassword.trim();
    if (!pwd || !pendingEncryptedText) return;
    setImportBusy(true);
    try {
      let imported: Vault;
      let importedSecretKey: string | undefined;
      if (pendingEncryptedType === "pgp") {
        const pgpResult = await importFromPgp(pendingEncryptedText, pwd);
        imported = pgpResult.vault;
        importedSecretKey = pgpResult.secretKey;
      } else {
        const result = await importEncryptedVault(pendingEncryptedText, pwd);
        imported = result.vault;
        importedSecretKey = result.secretKey;
      }


      if (importedSecretKey) {
        const { setStoredSecretKey } = await import("../storage/secretKeyStorage");
        await setStoredSecretKey(importedSecretKey);
      }
      finishImport(imported);
      setPendingEncryptedText(null);
      setPendingEncryptedType(null);
      setImportPassword("");
    } catch (e) {
      Alert.alert(t("common.error"), e instanceof Error ? e.message : String(e));
    } finally {
      setImportBusy(false);
    }
  };

  const handleImportFile = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ["application/json", "text/plain", "text/csv", "*/*"],
        copyToCacheDirectory: true
      });
      if (result.canceled || !result.assets?.length) return;
      setImportBusy(true);
      const asset = result.assets[0];
      const content = await FileSystem.readAsStringAsync(asset.uri);
      const text = content.trim();
      if (!text) {
        Alert.alert(t("common.error"), t("settings.emptyFile"));
        return;
      }


      if (isEncryptedExport(text)) {
        setPendingEncryptedText(text);
        setPendingEncryptedType("vk");
        setImportPassword("");
        return;
      }


      if (text.startsWith("-----BEGIN PGP ")) {
        setPendingEncryptedText(text);
        setPendingEncryptedType("pgp");
        setImportPassword("");
        return;
      }

      let imported: Vault;
      try {
        if (isOnePasswordPif(text)) {
          imported = import1PasswordPif(text);
        } else if (!text.startsWith("{")) {
          imported = importCsv(text);
        } else if (isProtonPassExport(text)) {
          imported = importProtonPassJson(text);
        } else {
          const data = JSON.parse(text);
          if (data.entries?.length > 0) {
            const base = createEmptyVault();
            imported = { ...base, entries: data.entries };


            if (data.secretKey && typeof data.secretKey === "string") {
              const { setStoredSecretKey } = await import("../storage/secretKeyStorage");
              await setStoredSecretKey(data.secretKey);
            }
          } else if (isBitwardenJson(text)) {
            imported = importBitwardenJson(text);
          } else {
            throw new Error("Unrecognized format.");
          }
        }
      } catch (e) {
        Alert.alert(t("common.error"), e instanceof Error ? e.message : String(e));
        return;
      }

      finishImport(imported);
    } catch (e) {
      Alert.alert(t("common.error"), e instanceof Error ? e.message : String(e));
    } finally {
      setImportBusy(false);
    }
  };

  const goBack = () => navigation.goBack();

  return (
    <SafeAreaView style={s.container} edges={["top", "left", "right"]}>
      <View style={s.header}>
        <TouchableOpacity onPress={goBack} style={s.backBtn}>
          <IconChevronLeft size={20} color={C.accent} />
          <Text style={s.backBtnText}>{t("common.back")}</Text>
        </TouchableOpacity>
        <Text style={s.headerTitle}>{t("settings.menuAdvanced")}</Text>
      </View>

      <ScrollView style={s.scroll} contentContainerStyle={s.content}>
        <View style={s.card}>
          <View style={s.sectionHeader}>
            <IconGlobe size={18} color={C.text} />
            <Text style={s.sectionTitle}>{t("settings.tabGeneral")}</Text>
          </View>
          <View style={s.chipRow}>
            {["en", "fr"].map((l) =>
            <TouchableOpacity
              key={l}
              style={[s.chip, locale === l && s.chipActive]}
              onPress={() => setLocale(l as any)}>
              
                  <Text style={[s.chipText, locale === l && s.chipTextActive]}>
                    {t(l === "en" ? "settingsPage.langEn" : "settingsPage.langFr")}
                  </Text>
                </TouchableOpacity>
            )}
            </View>
          </View>

        {}
        <View style={s.card}>
          <View style={s.sectionHeader}>
            <IconGlobe size={18} color={C.text} />
            <Text style={s.sectionTitle}>{t("settings.appearance")}</Text>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <View style={{ flex: 1, marginRight: 12 }}>
              <Text style={{ fontSize: 14, fontWeight: "500", color: C.text }}>{isDark ? t("settings.themeDark") : t("settings.themeLight")}</Text>
            </View>
            <TouchableOpacity
              style={[s.toggle, !isDark && s.toggleOn]}
              onPress={toggleTheme}
              activeOpacity={0.8}>
              
              <View style={[s.toggleKnob, !isDark && s.toggleKnobOn]} />
            </TouchableOpacity>
          </View>
        </View>



        {Platform.OS === "android" &&
        <View style={s.card}>
            <View style={[s.sectionHeader, { justifyContent: "space-between" }]}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <IconFolderOpen size={18} color={C.text} />
                <Text style={s.sectionTitle}>{t("settings.autofillSetup")}</Text>
              </View>
              {autofillActive !== null &&
            <View style={{
              backgroundColor: autofillActive ? "rgba(16,185,129,0.15)" : "rgba(245,158,11,0.15)",
              paddingHorizontal: 10,
              paddingVertical: 4,
              borderRadius: 12,
              borderWidth: 1,
              borderColor: autofillActive ? "rgba(16,185,129,0.3)" : "rgba(245,158,11,0.3)"
            }}>
                  <Text style={{
                fontSize: 11,
                fontWeight: "700",
                color: autofillActive ? "#34d399" : "#f59e0b",
                letterSpacing: 0.3
              }}>
                    {autofillActive ? t("common.active") : t("common.inactive")}
                  </Text>
                </View>
            }
            </View>
            <Text style={s.hint}>{t("settings.autofillSetupDescription")}</Text>
            <TouchableOpacity style={s.button} onPress={async () => {await openAutofillSettings();setTimeout(checkAutofillStatus, 1000);}}>
              <Text style={s.buttonText}>{t("settings.autofillSetupAction")}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.button} onPress={() => { becomeCredentialProvider(); }}>
              <Text style={s.buttonText}>Passkeys — devenir le fournisseur d'identifiants</Text>
            </TouchableOpacity>
          </View>
        }


        {}
        <View style={s.card}>
          <View style={s.sectionHeader}>
            <IconFolderOpen size={18} color={C.text} />
            <Text style={s.sectionTitle}>{t("header.import")}</Text>
          </View>
          <Text style={s.hint}>
            {t("settings.importDescription")}
          </Text>
          <TouchableOpacity
            style={s.button}
            onPress={handleImportFile}
            disabled={importBusy}>
            
            {importBusy && !pendingEncryptedText ?
            <ActivityIndicator color={C.text} size="small" /> :

            <Text style={s.buttonText}>{t("header.import")}</Text>
            }
          </TouchableOpacity>

          {pendingEncryptedText &&
          <View style={{ marginTop: 12 }}>
              <Text style={{ color: C.text, fontSize: 13, fontWeight: "600", marginBottom: 8 }}>
                {pendingEncryptedType === "pgp" ?
              t("syncAlerts.enterPgpPassphrase") :
              t("vaultContext.importEncryptedPrompt")}
              </Text>
              <TextInput
              style={s.input}
              placeholder={pendingEncryptedType === "pgp" ? "Passphrase" : t("common.masterPassword")}
              placeholderTextColor={C.textMuted}
              value={importPassword}
              onChangeText={setImportPassword}
              secureTextEntry
              autoCapitalize="none"
              onSubmitEditing={handleImportDecryptConfirm} />
            
              <View style={{ flexDirection: "row", gap: 8 }}>
                <TouchableOpacity
                style={[s.button, { flex: 1, alignItems: "center" }]}
                onPress={() => {
                  setPendingEncryptedText(null);
                  setPendingEncryptedType(null);
                  setImportPassword("");
                }}>
                
                  <Text style={s.buttonText}>{t("common.cancel")}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                style={[s.button, { flex: 1, alignItems: "center", backgroundColor: C.accent, borderColor: C.accent }]}
                onPress={handleImportDecryptConfirm}
                disabled={importBusy || !importPassword.trim()}>
                
                  {importBusy ?
                <ActivityIndicator color="#fff" size="small" /> :

                <Text style={[s.buttonText, { color: "#fff" }]}>{t("common.import")}</Text>
                }
                </TouchableOpacity>
              </View>
            </View>
          }
        </View>


        {}
        <View style={s.card}>
          <View style={s.sectionHeader}>
            <IconGlobe size={18} color={C.text} />
            <Text style={s.sectionTitle}>{t("settings.personalNodeTitle")}</Text>
          </View>
          <Text style={s.hint}>{t("settings.personalNodeHint")}</Text>
          {pnActive && (
            <Text style={[s.hint, { color: C.accent }]}>{t("settings.personalNodeActive")}</Text>
          )}
          <TouchableOpacity style={[s.button, { marginTop: 10 }]} onPress={handlePnPaste} activeOpacity={0.8}>
            <Text style={s.buttonText}>{t("settings.personalNodePaste")}</Text>
          </TouchableOpacity>
          {pnPasteInvalid && (
            <Text style={[s.hint, { color: C.destructive }]}>{t("settings.personalNodePasteInvalid")}</Text>
          )}
          <TextInput
            style={{ backgroundColor: "rgba(127,127,127,0.08)", color: C.text, borderRadius: 10, borderWidth: 1, borderColor: C.border, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, marginTop: 10 }}
            placeholder={t("settings.personalNodeRpcLabel")}
            placeholderTextColor={C.textMuted}
            value={pnCfg.rpcUrl}
            autoCapitalize="none"
            autoCorrect={false}
            onChangeText={(v) => setPnCfg((p) => ({ ...p, rpcUrl: v }))}
          />
          <TextInput
            style={{ backgroundColor: "rgba(127,127,127,0.08)", color: C.text, borderRadius: 10, borderWidth: 1, borderColor: C.border, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, marginTop: 8 }}
            placeholder={t("settings.personalNodeTokenLabel")}
            placeholderTextColor={C.textMuted}
            value={pnCfg.token}
            secureTextEntry
            onChangeText={(v) => setPnCfg((p) => ({ ...p, token: v }))}
          />
          <TextInput
            style={{ backgroundColor: "rgba(127,127,127,0.08)", color: C.text, borderRadius: 10, borderWidth: 1, borderColor: C.border, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, marginTop: 8 }}
            placeholder="Gateway URL"
            placeholderTextColor={C.textMuted}
            value={pnCfg.gatewayUrl}
            autoCapitalize="none"
            autoCorrect={false}
            onChangeText={(v) => setPnCfg((p) => ({ ...p, gatewayUrl: v }))}
          />
          <TextInput
            style={{ backgroundColor: "rgba(127,127,127,0.08)", color: C.text, borderRadius: 10, borderWidth: 1, borderColor: C.border, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, marginTop: 8 }}
            placeholder={t("settings.personalNodeIpnsLabel")}
            placeholderTextColor={C.textMuted}
            value={pnCfg.ipnsName}
            autoCapitalize="none"
            autoCorrect={false}
            onChangeText={(v) => setPnCfg((p) => ({ ...p, ipnsName: v }))}
          />
          <View style={{ flexDirection: "row", gap: 10, marginTop: 12 }}>
            <TouchableOpacity style={[s.button, { flex: 1 }]} onPress={handlePnTest} disabled={pnTest === "testing"} activeOpacity={0.8}>
              <Text style={s.buttonText}>{pnTest === "testing" ? "…" : t("settings.personalNodeTest")}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[s.button, { flex: 1 }]} onPress={handlePnSave} activeOpacity={0.8}>
              <Text style={s.buttonText}>{t("common.save")}</Text>
            </TouchableOpacity>
          </View>
          {pnTest === "ok" && <Text style={[s.hint, { color: "#34d399" }]}>{t("settings.personalNodeTestOk")}</Text>}
          {pnTest === "fail" && <Text style={[s.hint, { color: C.destructive }]}>{t("settings.personalNodeTestFail")}</Text>}
        </View>

        <View style={[s.card, { borderColor: "rgba(239,68,68,0.3)" }]}>
          <View style={s.sectionHeader}>
            <IconAlertTriangle size={18} color={C.destructive} />
          <Text style={[s.sectionTitle, { color: C.destructive }]}>{t("settings.dangerZone")}</Text>
          </View>
          <Text style={s.hint}>{t("settings.resetVaultDescription")}</Text>
          <TouchableOpacity
            style={[s.button, { backgroundColor: "rgba(239,68,68,0.1)", borderColor: "rgba(239,68,68,0.2)" }]}
            onPress={() => {
              Alert.alert(
                t("settings.resetVault"),
                t("settings.resetVaultConfirm"),
                [
                { text: t("common.cancel"), style: "cancel" },
                { text: t("settings.resetVault"), style: "destructive", onPress: resetApp }]

              );
            }}>
            
            <Text style={[s.buttonText, { color: C.destructive }]}>{t("settings.resetVault")}</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>);

}

const SettingsAdvancedStyles = () => StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
    backgroundColor: C.surface,
    ...shadows.header
  },
  backBtn: { flexDirection: "row", alignItems: "center", gap: 4, width: 80 },
  backBtnText: { color: C.accent, fontSize: 16, fontWeight: "500" },
  headerTitle: { flex: 1, fontSize: 17, fontWeight: "600", color: C.text, textAlign: "center", marginRight: 80 },
  scroll: { flex: 1 },
  content: { padding: 16, gap: 16 },
  card: {
    backgroundColor: C.surface,
    borderRadius: R.lg,
    padding: 16,
    borderWidth: 1,
    borderColor: C.border,
    ...shadows.card
  },
  sectionHeader: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 12 },
  sectionTitle: { fontSize: 16, fontWeight: "700", color: C.text, letterSpacing: -0.2 },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: R.pill,
    backgroundColor: C.surfaceHover,
    borderWidth: 1,
    borderColor: C.border
  },
  chipActive: { backgroundColor: C.accent, borderColor: C.accent },
  chipText: { fontSize: 13, color: C.textMuted, fontWeight: "500" },
  chipTextActive: { color: "#fff", fontWeight: "600" },
  hint: { color: C.textMuted, fontSize: 14, marginBottom: 12 },
  button: {
    backgroundColor: C.surfaceHover,
    borderRadius: R.pill,
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: C.border,
    alignSelf: "flex-start",
    marginTop: 8
  },
  buttonText: { color: C.text, fontSize: 13, fontWeight: "600" },
  toggle: {
    width: 50,
    height: 30,
    borderRadius: 15,
    backgroundColor: C.surfaceHover,
    justifyContent: "center",
    paddingHorizontal: 3,
    borderWidth: 1,
    borderColor: C.border
  },
  toggleOn: { backgroundColor: C.accent, borderColor: C.accent },
  toggleKnob: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "#fff"
  },
  toggleKnobOn: { alignSelf: "flex-end" },
  input: {
    backgroundColor: C.bg,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: R.sm,
    padding: 10,
    color: C.text,
    fontSize: 14,
    marginBottom: 8
  }
});