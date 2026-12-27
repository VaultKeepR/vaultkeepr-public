import React, { useState, useCallback } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
  ScrollView,
  KeyboardAvoidingView,
  Platform } from
"react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import { useVault } from "../context/VaultContext";
import { useLocale } from "../context/LocaleContext";
import { FragmentHint } from "../components/FragmentHint";
import { useArgon2 } from "../sync/Argon2WebView";
import { IconChevronLeft } from "../components/Icons";
import {
  combineFragmentsAndDecrypt,
  decryptFragment,
  getFragmentFromChain,
  isContractConfigured,
  type FragmentContractConfig } from
"@vaultkeepr/recovery";
import { fetchFromStorage } from "@vaultkeepr/ipfs";
import { getDeviceFragment } from "../storage/fragmentStorage";
import type { DeriveKeyPasswordFn } from "../storage/vaultStorage";
import type { EncryptedFragmentPayload } from "@vaultkeepr/core";
import { C, R, shadows, useThemedStyles } from "../theme";
import { useSecureScreen } from "../hooks/useSecureScreen";
import { resolveFragmentedRecoveryManifest } from "../sync/fragmentedLookup";

const API_BASE = process.env.EXPO_PUBLIC_API_URL || "https://vaultkeepr.xyz";
const CONTRACT_ADDRESS = process.env.EXPO_PUBLIC_FRAGMENT_CONTRACT_ADDRESS || "";

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64.replace(/\s/g, ""));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}


interface EncryptedVaultPayload {
  ciphertext: string;
  nonce: string;
  commitment?: string;
}

export default function FragmentedRecoveryScreen() {
  const s = useThemedStyles(() => FragmentedRecoveryStyles());
  const { t } = useLocale();
  useSecureScreen();
  const { setViewState, unlockWithVault } = useVault();
  const { computeArgon2 } = useArgon2();
  const navigation = useNavigation();
  const goBack = () => navigation.goBack();

  const [recoveryId, setRecoveryId] = useState("");
  const [accountAddress, setAccountAddress] = useState("");
  const [password, setPassword] = useState("");
  const [contactFragmentB64, setContactFragmentB64] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const deriveKeyPwdViaWebView: DeriveKeyPasswordFn = useCallback(
    async (pwd, salt) => {
      const pwBytes = new TextEncoder().encode(pwd);
      return computeArgon2(pwBytes, salt, { t: 3, m: 65536, p: 4, dkLen: 32 });
    },
    [computeArgon2]
  );

  const handleRecover = async () => {
    const rid = recoveryId.trim();
    const pwd = password.trim();
    if (!rid) {
      setError(t("fragmented.errorRecoveryIdRequired"));
      return;
    }
    if (!pwd) {
      setError(t("fragmented.errorPasswordRequired"));
      return;
    }
    if (rid.length !== 32 || !/^[a-f0-9]+$/.test(rid)) {
      setError(t("fragmented.errorRecoveryIdInvalid"));
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const lookup = await resolveFragmentedRecoveryManifest(rid, accountAddress, (lookupIdHash) =>
        fetch(`${API_BASE}/api/fragmented/${lookupIdHash}`)
      );
      if (!lookup.ok) {
        if (lookup.reason === "http-error") throw new Error(lookup.error || `Manifest: ${lookup.status}`);
        throw new Error("Manifest: 404");
      }
      const { manifest, lookupIdHash, candidates } = lookup;

      const [vaultJson, ...deviceResults] = await Promise.all([
        fetchFromStorage(manifest.vaultCid),
        ...candidates.map(async (candidate) => ({
          candidate,
          device: await getDeviceFragment(candidate).catch(() => null)
        }))
      ]);

      const encryptedVault = JSON.parse(vaultJson) as EncryptedVaultPayload;

      const fragments: Uint8Array[] = [];

      const deviceResult = deviceResults.find((entry) => entry.device);
      if (deviceResult?.device) {
        fragments.push(deviceResult.device.fragment);
      }

      if (contactFragmentB64.trim()) {
        try {
          const contactBytes = base64ToBytes(contactFragmentB64.trim());
          fragments.push(contactBytes);
        } catch {
          throw new Error(t("fragmented.errorContactPartInvalid"));
        }
      }

      const contractConfig: FragmentContractConfig = {
        contractAddress: CONTRACT_ADDRESS
      };
      if (isContractConfigured(contractConfig)) {
        const contractPayload = await getFragmentFromChain(lookupIdHash, contractConfig);
        if (contractPayload) {
          try {
            const payload = JSON.parse(contractPayload) as EncryptedFragmentPayload;
            fragments.push(decryptFragment(payload, rid));
          } catch {

          }
        }
      }

      for (const [idxStr, cid] of Object.entries(manifest.partCids)) {
        const partJson = await fetchFromStorage(cid);
        const payload = JSON.parse(partJson) as EncryptedFragmentPayload;
        const decrypted = decryptFragment(payload, rid);
        fragments.push(decrypted);
      }

      if (fragments.length < manifest.threshold) {
        throw new Error(
          t("fragmented.errorPartsInsufficient").
          replace("{have}", String(fragments.length)).
          replace("{need}", String(manifest.threshold))
        );
      }

      const vault = await combineFragmentsAndDecrypt(
        fragments,
        { ...encryptedVault, version: 2 },
        manifest.threshold
      );

      await unlockWithVault(vault, pwd, deriveKeyPwdViaWebView, { offerBiometric: true });
      setViewState("list");
      Alert.alert(t("common.success"), t("fragmented.recoverySuccessBody"));
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setError(msg);
      Alert.alert(t("common.error"), msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={s.safe} edges={["top"]}>
      <View style={s.header}>
        <TouchableOpacity style={s.backButton} onPress={goBack} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <IconChevronLeft size={22} color={C.accent} />
            <Text style={s.backButtonText}>{t("common.back")}</Text>
          </View>
        </TouchableOpacity>
        <Text style={s.title}>{t("fragmented.recoveryTitle")}</Text>
      </View>
      <KeyboardAvoidingView
        style={s.keyboard}
        behavior={Platform.OS === "ios" ? "padding" : undefined}>
        
        <ScrollView
          style={s.scroll}
          contentContainerStyle={s.scrollContent}
          keyboardShouldPersistTaps="handled">
          
          <Text style={s.desc}>{t("fragmented.recoveryDesc")}</Text>

          <View style={s.labelRow}>
            <Text style={s.labelInline}>{t("fragmented.recoveryIdLabel")}</Text>
            <FragmentHint text={t("fragmented.tooltipRecoveryIdRecover")} title={t("common.details")} />
          </View>
          <TextInput
            style={s.input}
            value={recoveryId}
            onChangeText={setRecoveryId}
            placeholder={t("fragmented.recoveryIdPlaceholder")}
            placeholderTextColor={C.textMuted}
            autoCapitalize="none"
            autoCorrect={false}
            editable={!loading} />

          <View style={s.labelRow}>
            <Text style={s.labelInline}>{t("fragmented.accountAddressLabel")}</Text>
            <FragmentHint text={t("fragmented.accountAddressHint")} title={t("common.details")} />
          </View>
          <TextInput
            style={s.input}
            value={accountAddress}
            onChangeText={setAccountAddress}
            placeholder={t("fragmented.accountAddressPlaceholder")}
            placeholderTextColor={C.textMuted}
            autoCapitalize="none"
            autoCorrect={false}
            editable={!loading} />

          <View style={s.labelRow}>
            <Text style={s.labelInline}>{t("common.masterPassword")}</Text>
            <FragmentHint text={t("fragmented.tooltipMasterPasswordRecover")} title={t("common.details")} />
          </View>
          <TextInput
            style={s.input}
            value={password}
            onChangeText={setPassword}
            placeholder={t("fragmented.passwordPlaceholder")}
            placeholderTextColor={C.textMuted}
            secureTextEntry
            autoCapitalize="none"
            editable={!loading} />

          <View style={s.labelRow}>
            <Text style={s.labelInline}>{t("fragmented.contactPartLabel")}</Text>
            <FragmentHint text={t("fragmented.tooltipContactPartRecover")} title={t("common.details")} />
          </View>
          <TextInput
            style={[s.input, s.inputMultiline]}
            value={contactFragmentB64}
            onChangeText={setContactFragmentB64}
            placeholder={t("fragmented.contactPartPlaceholder")}
            placeholderTextColor={C.textMuted}
            multiline
            autoCapitalize="none"
            editable={!loading} />
          

          {error ? <Text style={s.error}>{error}</Text> : null}

          <TouchableOpacity
            style={s.btn}
            onPress={handleRecover}
            disabled={loading || !recoveryId.trim() || !password.trim()}>
            
            {loading ?
            <ActivityIndicator color="#fff" /> :

            <Text style={s.btnText}>{t("fragmented.recoverVault")}</Text>
            }
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>);

}

const FragmentedRecoveryStyles = () => StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.bg },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    paddingVertical: 12,
    minHeight: 56,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
    backgroundColor: C.surface,
    ...(Platform.OS === "ios" ? shadows.header : { elevation: 4 })
  },
  backButton: {
    minWidth: 44,
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 12
  },
  backButtonText: { color: C.accent, fontSize: 17, fontWeight: "600" },
  title: {
    fontSize: 17,
    fontWeight: "700",
    color: C.text,
    marginLeft: 0,
    flex: 1,
    textAlign: "center",
    marginRight: 44
  },
  keyboard: { flex: 1 },
  scroll: { flex: 1 },
  scrollContent: { padding: 20, paddingBottom: 60 },
  desc: { fontSize: 14, color: C.textMuted, marginBottom: 24, lineHeight: 20 },
  labelRow: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 8 },
  labelInline: { fontSize: 12, color: C.textMuted, flex: 1, textTransform: "uppercase", letterSpacing: 0.5, fontWeight: "600" },
  input: {
    backgroundColor: "rgba(255,255,255,0.04)",
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: R.md,
    padding: 16,
    fontSize: 15,
    color: C.text,
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
    marginBottom: 20
  },
  inputMultiline: { minHeight: 120, textAlignVertical: "top" },
  error: {
    color: C.destructive,
    fontSize: 14,
    textAlign: "center",
    backgroundColor: "rgba(224,74,74,0.1)",
    padding: 12,
    borderRadius: R.sm,
    borderWidth: 1,
    borderColor: "rgba(224,74,74,0.2)",
    marginBottom: 16,
    fontWeight: "600"
  },
  btn: {
    backgroundColor: C.accent,
    borderRadius: R.md,
    paddingVertical: 16,
    alignItems: "center",
    ...(Platform.OS === "ios" ? shadows.primaryBtn : { elevation: 4 })
  },
  btnText: { color: "#fff", fontWeight: "800", fontSize: 17 }
});