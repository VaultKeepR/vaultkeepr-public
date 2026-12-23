import React, { useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, TextInput, ActivityIndicator, Alert, Linking, Platform } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import { useVault } from "../context/VaultContext";
import { useWallet } from "../context/WalletContext";
import { useLocale } from "../context/LocaleContext";
import { FragmentHint } from "../components/FragmentHint";
import { IconChevronLeft } from "../components/Icons";
import {
  createFragmentedVault,
  generateRecoveryId,
  encryptFragmentsForStorage,
  DEFAULT_FRAGMENTED_CONFIG,
  isContractConfigured,
  getStoreFragmentTxParams,
  getFragmentNonceFromChain,
  waitForFragmentOwnership,
  type FragmentContractConfig } from
"@vaultkeepr/recovery";
import { saveDeviceFragment } from "../storage/fragmentStorage";
import { hasBackupRecoveryEnvelope } from "../storage/backupRecoveryStorage";
import { copyWithAutoClear } from "../lib/secureClipboard";
import { getFragmentDomain, signStoreFragmentMeta } from "@vaultkeepr/core";
import { getStoredSecretKey } from "../storage/secretKeyStorage";
import { C, R, shadows, useThemedStyles } from "../theme";
import { useSecureScreen } from "../hooks/useSecureScreen";

const API_BASE = process.env.EXPO_PUBLIC_API_URL || "https://vaultkeepr.xyz";

const CONTRACT_ADDRESS = process.env.EXPO_PUBLIC_FRAGMENT_CONTRACT_ADDRESS || "";

export default function FragmentedSetupScreen() {
  const s = useThemedStyles(() => FragmentedSetupStyles());
  const { t } = useLocale();
  useSecureScreen();
  const navigation = useNavigation();
  const { vault, setViewState, getMasterPasswordForSync } = useVault();
  const { address, sendTransaction } = useWallet();
  const [recoveryId, setRecoveryId] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [contactFragmentB64, setContactFragmentB64] = useState<string | null>(null);
  const [lookupIdHash, setLookupIdHash] = useState<string | null>(null);
  const [smartcontractPayload, setSmartcontractPayload] = useState<string | null>(null);
  const [storeOnChainLoading, setStoreOnChainLoading] = useState(false);
  const [storeOnChainDone, setStoreOnChainDone] = useState(false);
  const [storeTxHash, setStoreTxHash] = useState<string | null>(null);
  const goBack = () => navigation.goBack();

  const handleGenerate = () => {
    setRecoveryId(generateRecoveryId());
  };

  const handleSetup = async () => {
    if (!vault || !recoveryId.trim()) {
      Alert.alert(t("common.error"), t("fragmented.errorRecoveryIdRequired"));
      return;
    }
    if (!(await hasBackupRecoveryEnvelope())) {
      Alert.alert(t("common.error"), t("backupPassword.shamirRequired"));
      return;
    }
    setLoading(true);
    try {
      const { encryptedVault, fragments, lookupIdHash, config } = await createFragmentedVault(
        vault,
        recoveryId.trim(),
        DEFAULT_FRAGMENTED_CONFIG
      );
      await saveDeviceFragment(lookupIdHash, fragments[config.distribution.device], config.distribution.device);
      const encryptedParts = encryptFragmentsForStorage(
        fragments,
        recoveryId.trim(),
        [config.distribution.ipfs, config.distribution.contact, config.distribution.smartcontract, config.distribution.api]
      );
      const encryptedVaultJson = JSON.stringify({
        ciphertext: encryptedVault.ciphertext,
        nonce: encryptedVault.nonce,
        commitment: encryptedVault.commitment
      });
      const res = await fetch(`${API_BASE}/api/fragmented/setup`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lookupIdHash,
          encryptedVault: encryptedVaultJson,
          encryptedParts,
          threshold: config.threshold,
          total: config.total
        })
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data?.error || `${res.status}`);
      }
      const contactIdx = config.distribution.contact;
      const contactFragment = fragments[contactIdx];
      const b64 = Buffer.from(contactFragment).toString("base64");
      setContactFragmentB64(b64);
      setLookupIdHash(lookupIdHash);
      setSmartcontractPayload(JSON.stringify(encryptedParts[2]));
      setDone(true);
    } catch (e) {
      Alert.alert(t("common.error"), e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  };

  const handleCopyRecoveryId = async () => {
    if (recoveryId) await copyWithAutoClear(recoveryId);
    Alert.alert(t("common.copied"), t("fragmented.recoveryIdCopiedAlert"));
  };

  const handleCopyContactFragment = async () => {
    if (contactFragmentB64) await copyWithAutoClear(contactFragmentB64);
    Alert.alert(t("common.copied"), t("fragmented.contactPartCopiedAlert"));
  };

  const contractConfig: FragmentContractConfig = { contractAddress: CONTRACT_ADDRESS };
  const handleStoreOnChain = async () => {
    if (!lookupIdHash || !smartcontractPayload || !isContractConfigured(contractConfig)) return;

    setStoreOnChainLoading(true);
    let expectedOwner = "";
    try {
      if (address) {

        const params = getStoreFragmentTxParams(lookupIdHash, smartcontractPayload, contractConfig);
        const txHash = await sendTransaction({
          to: params.to,
          data: params.data,
          value: params.value
        });
        setStoreTxHash(txHash);
        expectedOwner = address;
      } else {

        const password = await getMasterPasswordForSync();
        if (!password) throw new Error(t("nfcSetup.errorAnonymousSignature"));

        const encryptedPrefix = smartcontractPayload.startsWith("0x") ? smartcontractPayload : `0x${Buffer.from(smartcontractPayload).toString("hex")}`;

        const sk = await getStoredSecretKey();
        const nonce = await getFragmentNonceFromChain(lookupIdHash, contractConfig);
        if (nonce === null) throw new Error("fragment nonce unavailable");
        const domain = getFragmentDomain({ chainId: 8453, verifyingContract: CONTRACT_ADDRESS });
        const { signature, owner } = await signStoreFragmentMeta(password, lookupIdHash, encryptedPrefix, nonce, domain, sk || undefined);

        const res = await fetch(`${API_BASE}/api/fragmented/relay`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            lookupIdHash,
            encryptedPayload: encryptedPrefix,
            owner,
            nonce: nonce.toString(),
            signature,
            chainId: 8453
          })
        });

        if (!res.ok) {
          const data = await res.json();
          throw new Error(data?.error || `Relayer HTTP ${res.status}`);
        }

        const data = await res.json();
        setStoreTxHash(data.txHash);
        expectedOwner = owner;
      }

      const ownerOk = await waitForFragmentOwnership(lookupIdHash, expectedOwner, contractConfig);
      if (!ownerOk) throw new Error(t("fragmented.storeVerifyFailed"));
      setStoreOnChainDone(true);
      Alert.alert(t("common.success"), t("fragmented.storeOnChainDone"));
    } catch (e) {
      Alert.alert(t("common.error"), e instanceof Error ? e.message : String(e));
    } finally {
      setStoreOnChainLoading(false);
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
        <Text style={s.title}>{t("fragmented.title")}</Text>
      </View>
      <ScrollView style={s.scroll} contentContainerStyle={s.scrollContent}>
        {!done ?
        <>
            <Text style={s.desc}>{t("fragmented.setupDesc")}</Text>
            <View style={s.labelRow}>
              <Text style={s.labelInline}>{t("fragmented.recoveryIdLabel")}</Text>
              <FragmentHint text={t("fragmented.tooltipRecoveryIdSetup")} title={t("common.details")} />
            </View>
            <View style={s.row}>
              <TextInput
              style={s.input}
              value={recoveryId}
              onChangeText={setRecoveryId}
              placeholder={t("fragmented.placeholderGenerateOrPaste")}
              placeholderTextColor={C.textMuted}
              autoCapitalize="none"
              autoCorrect={false} />
            
              <TouchableOpacity style={s.genBtn} onPress={handleGenerate}>
                <Text style={s.genBtnText}>{t("fragmented.generateRecoveryId")}</Text>
              </TouchableOpacity>
            </View>
            <View style={s.activateRow}>
              <TouchableOpacity
              style={[s.btn, { flex: 1 }]}
              onPress={handleSetup}
              disabled={loading || !recoveryId.trim()}>
              
                {loading ? <ActivityIndicator color="#fff" /> : <Text style={s.btnText}>{t("fragmented.activate3of5")}</Text>}
              </TouchableOpacity>
              <FragmentHint text={t("fragmented.tooltipActivate3of5")} title={t("common.details")} />
            </View>
          </> :

        <>
            <Text style={s.success}>{t("fragmented.partsUploaded")}</Text>
            <View style={s.labelRow}>
              <Text style={s.labelInline}>{t("fragmented.saveRecoveryId")}</Text>
              <FragmentHint text={t("fragmented.tooltipRecoveryIdAfterSetup")} title={t("common.details")} />
            </View>
            <TouchableOpacity style={s.recoveryBox} onPress={handleCopyRecoveryId}>
              <Text style={s.recoveryText} selectable>{recoveryId}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.copyBtn} onPress={handleCopyRecoveryId}>
              <Text style={s.copyBtnText}>{t("fragmented.copyRecoveryId")}</Text>
            </TouchableOpacity>
            <View style={s.labelRow}>
              <Text style={s.labelInline}>{t("fragmented.contactPartExport")}</Text>
              <FragmentHint text={t("fragmented.tooltipContactPart")} title={t("common.details")} />
            </View>
            <TouchableOpacity style={s.copyBtn} onPress={handleCopyContactFragment}>
              <Text style={s.copyBtnText}>{t("fragmented.pasteContactPart")}</Text>
            </TouchableOpacity>
            {isContractConfigured(contractConfig) && lookupIdHash && smartcontractPayload && !storeOnChainDone &&
          <View style={s.storeRow}>
              <TouchableOpacity
              style={[s.copyBtn, { flex: 1, marginTop: 8, marginBottom: 0 }]}
              onPress={handleStoreOnChain}
              disabled={storeOnChainLoading}>
            
                {storeOnChainLoading ?
              <ActivityIndicator size="small" color={C.accent} /> :

              <Text style={s.copyBtnText}>
                    {t("fragmented.storeOnChain")}
                  </Text>
              }
              </TouchableOpacity>
              <FragmentHint text={t("fragmented.tooltipStoreOnChain")} title={t("common.details")} />
            </View>
          }
            {storeOnChainDone &&
          <View style={{ marginTop: 8 }}>
                <Text style={s.success}>{t("fragmented.storeOnChainDone")}</Text>
                {storeTxHash &&
            <TouchableOpacity
              onPress={() => Linking.openURL(`https://basescan.org/tx/${storeTxHash}`)}
              style={{ marginTop: 4 }}>
              
                    <Text style={{ fontSize: 12, color: C.accent }}>{t("fragmented.viewTransaction")}</Text>
                  </TouchableOpacity>
            }
              </View>
          }
            <TouchableOpacity style={[s.btn, { marginTop: 24 }]} onPress={goBack}>
              <Text style={s.btnText}>{t("common.close")}</Text>
            </TouchableOpacity>
          </>
        }
      </ScrollView>
    </SafeAreaView>);

}

const FragmentedSetupStyles = () => StyleSheet.create({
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
  scroll: { flex: 1 },
  scrollContent: { padding: 20, paddingBottom: 60 },
  desc: { fontSize: 14, color: C.textMuted, marginBottom: 24, lineHeight: 20 },
  labelRow: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 8 },
  labelInline: { fontSize: 12, color: C.textMuted, flex: 1, textTransform: "uppercase", letterSpacing: 0.5, fontWeight: "600" },
  activateRow: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 12 },
  storeRow: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 12 },
  row: { flexDirection: "row", gap: 12, marginBottom: 20 },
  input: {
    flex: 1,
    backgroundColor: "rgba(255,255,255,0.04)",
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: R.md,
    padding: 16,
    fontSize: 15,
    color: C.text,
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace"
  },
  genBtn: {
    paddingHorizontal: 16,
    justifyContent: "center",
    borderWidth: 1,
    borderColor: C.accent,
    borderRadius: R.md,
    backgroundColor: "rgba(255,255,255,0.02)"
  },
  genBtnText: { color: C.accent, fontWeight: "700", fontSize: 14 },
  btn: {
    backgroundColor: C.accent,
    borderRadius: R.md,
    paddingVertical: 16,
    alignItems: "center",
    ...(Platform.OS === "ios" ? shadows.primaryBtn : { elevation: 4 })
  },
  btnText: { color: "#fff", fontWeight: "800", fontSize: 17 },
  success: {
    fontSize: 16,
    fontWeight: "700",
    color: "#4ade80",
    marginBottom: 20,
    textAlign: "center",
    backgroundColor: "rgba(74,222,128,0.1)",
    padding: 12,
    borderRadius: R.md,
    borderWidth: 1,
    borderColor: "rgba(74,222,128,0.2)"
  },
  recoveryBox: {
    backgroundColor: "rgba(0,0,0,0.2)",
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: R.md,
    padding: 16,
    marginBottom: 12
  },
  recoveryText: {
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
    fontSize: 13,
    color: C.accent,
    fontWeight: "700",
    textAlign: "center"
  },
  copyBtn: {
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: R.md,
    marginBottom: 12,
    backgroundColor: "rgba(255,255,255,0.02)",
    alignItems: "center",
    justifyContent: "center"
  },
  copyBtnText: { color: C.accent, fontWeight: "700", fontSize: 15 }
});