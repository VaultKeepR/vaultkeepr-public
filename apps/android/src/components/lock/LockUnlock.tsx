import { logger } from "@vaultkeepr/logger";
import React, { useState, useCallback, useEffect, useRef } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
  Modal,
  ScrollView,
  KeyboardAvoidingView,
  Platform } from
"react-native";
import { Fingerprint, ScanFace, Lock, KeyRound, Smartphone } from "lucide-react-native";
import * as Keychain from "react-native-keychain";
import { Buffer } from "buffer";
import { C, R, Glass, useThemedStyles } from "../../theme";
import { BackButton } from "./BackButton";

import { MethodCard } from "./MethodCard";
import { Separator } from "./Separator";
import { FadeInView } from "../FadeInView";
import { ButtonPrimary } from "../ButtonPrimary";
import { useReduceMotion } from "../../hooks/useReduceMotion";
import { useLocale } from "../../context/LocaleContext";
import { useVault } from "../../context/VaultContext";
import { useArgon2 } from "../../sync/Argon2WebView";
import { joinKdfFromWebView, receiveJoinCodeIos } from "../../sync/keyJoin";
import { getStoredSecretKey, setStoredSecretKey } from "../../storage/secretKeyStorage";
import { useLoadFromIpfs } from "../../hooks/useLoadFromIpfs";
import { useNfc } from "../../context/NfcContext";
import { useNavigation, type NavigationProp } from "@react-navigation/native";
import type { RootStackParamList } from "../../navigation/RootNavigator";
import type { DeriveKeyPasswordFn } from "../../storage/vaultStorage";
import { LogoShield, IconSettings } from "../Icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { markUnlocked } from "../../lib/sessionTtl";

interface LockUnlockProps {
  onBack: () => void;
  biometryType: string | null;
  hasStoredVault: boolean;
}

export function LockUnlock({ onBack, biometryType, hasStoredVault }: LockUnlockProps) {
  const s = useThemedStyles(() => LockUnlockStyles());
  const { t } = useLocale();
  const reduceMotion = useReduceMotion();
  const navigation = useNavigation<NavigationProp<RootStackParamList>>();
  const {
    unlock,
    unlockWithBiometric,
    unlockWithDeviceKey,
    hasDeviceKey,
    getBackupPasswordStatus,
    error,
    setError,
    loading
  } = useVault();
  const { computeArgon2 } = useArgon2();
  const {
    loadFromIpfs,
    loading: ipfsLoading,
    loadingStep: ipfsLoadingStep,
    error: ipfsError,
    setError: setIpfsError,
    address
  } = useLoadFromIpfs();
  const { isSupported: nfcSupported, readNfcSeed } = useNfc();

  const [password, setPassword] = useState("");
  const [showIpfsFlow, setShowIpfsFlow] = useState(false);
  const [hasKey, setHasKey] = useState<boolean | null>(null);
  const [joinCode, setJoinCode] = useState("");
  const [joinBusy, setJoinBusy] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [joinDone, setJoinDone] = useState(false);
  const [ipfsPassword, setIpfsPassword] = useState("");
  const [showBioEnroll, setShowBioEnroll] = useState(false);
  const [bioEnrollPwd, setBioEnrollPwd] = useState("");
  const [hasBackupPassword, setHasBackupPwd] = useState(false);
  // Offering "open with the device key" needs a key on this device; without one there is
  // nothing to open the remote payload with.
  const [deviceKeyAvailable, setDeviceKeyAvailable] = useState(false);

  useEffect(() => {
    hasDeviceKey().then(setDeviceKeyAvailable).catch(() => setDeviceKeyAvailable(false));
  }, [hasDeviceKey]);

  useEffect(() => {
    getBackupPasswordStatus().then(setHasBackupPwd).catch(() => {});
  }, [getBackupPasswordStatus]);

  // Auto-prompt biometrie au mount, une seule fois (pas de boucle après échec)
  const bioAutoAttempted = useRef(false);
  useEffect(() => {
    if (bioAutoAttempted.current || loading) return;
    if (!biometryType || !hasStoredVault) return;
    bioAutoAttempted.current = true;
    void unlockWithBiometric();
  }, [biometryType, hasStoredVault, loading, unlockWithBiometric]);

  const deriveKeyPwdViaWebView: DeriveKeyPasswordFn = useCallback(
    async (pwd, salt) => {
      const pwBytes = new TextEncoder().encode(pwd);
      return computeArgon2(pwBytes, salt, { t: 3, m: 65536, p: 4, dkLen: 32 });
    },
    [computeArgon2]
  );


  const handleNfcConnect = async () => {
    try {
      const payload = await readNfcSeed(t("unlock.nfcPromptScan"));
      if (!payload) return;

      if (payload.startsWith("vk2:") || payload.startsWith("vk3:")) {
        const keychainResult = await Keychain.getGenericPassword({
          service: "com.vaultkeeper.nfc",
          authenticationPrompt: { title: t("unlock.nfcPromptAuth") }
        });
        if (!keychainResult || !keychainResult.password) {
          Alert.alert(t("unlock.nfcNotConfiguredTitle"), t("unlock.nfcDeviceSecretMissing"));
          return;
        }
        const { decryptNfcPayload } = require("@vaultkeepr/core");
        const { hexToBytes } = require("@noble/hashes/utils.js");
        const stored = JSON.parse(keychainResult.password);
        const deviceSecret = hexToBytes(stored.secret);
        const storedPin = stored.pin;
        const extractedPwd = decryptNfcPayload(payload, deviceSecret, storedPin);
        await unlock(extractedPwd, deriveKeyPwdViaWebView);
      } else if (payload.startsWith("vk1:")) {
        const parts = payload.split(":");
        if (parts.length < 3) throw new Error(t("unlock.nfcFormatInvalid"));
        let authSuccess = false;
        try {
          const LocalAuthentication = await import("expo-local-authentication");
          const hasHardware = await LocalAuthentication.hasHardwareAsync();
          const isEnrolled = await LocalAuthentication.isEnrolledAsync();
          if (hasHardware && isEnrolled) {
            const auth = await LocalAuthentication.authenticateAsync({
              promptMessage: t("unlock.nfcPromptAuth"),
              fallbackLabel: t("unlock.nfcFallback")
            });
            authSuccess = auth.success;
          } else {authSuccess = true;}
        } catch {authSuccess = true;}
        if (!authSuccess) {
          Alert.alert(t("unlock.nfcAuthFailedTitle"), t("unlock.nfcAuthFailedDesc"));
          return;
        }
        const encodedPwd = parts[2];
        const extractedPwd = Buffer.from(encodedPwd, "base64").toString("utf-8");
        await unlock(extractedPwd, deriveKeyPwdViaWebView);
        setTimeout(() => {
          Alert.alert(t("unlock.nfcUpgradeTitle"), t("unlock.nfcUpgradeDesc"));
        }, 1500);
      } else if (payload.startsWith("vkuid:")) {
        const uid = payload.replace("vkuid:", "");
        Alert.alert("Hardware ID", t("unlock.nfcChipRecognizedNoSecret").replace("{uid}", uid));
      } else {
        Alert.alert(t("unlock.nfcNotConfiguredTitle"), t("unlock.nfcNotConfiguredDesc"));
      }
    } catch (e: any) {
      if (e.message !== "cancelled") {
        logger.error("[NFC-Unlock] Error:", e);
        Alert.alert(t("common.error"), e.message || t("unlock.nfcReadError"));
      }
    }
  };


  const handleUnlock = async () => {
    setError(null);
    if (!password.trim()) return;
    await unlock(password.trim(), deriveKeyPwdViaWebView);
  };

  // Opens the vault with the key held by this device and adopts the typed password, then says
  // so: the local vault is re-encrypted under that password.
  const handleDeviceKeyUnlock = async () => {
    try {
      await unlockWithDeviceKey(password.trim(), deriveKeyPwdViaWebView);
      Alert.alert(t("unlock.backupResealed"));
    } catch {

      // unlockWithDeviceKey already set the message in the context error.
    }
  };


  const handleBiometricUnlock = async () => {

    await unlockWithBiometric();
  };


  const handleLoadFromIpfsPress = () => {
    setError(null);
    setIpfsError(null);
    if (!ipfsPassword.trim()) {setIpfsError(t("unlock.enterPassword"));return;}
    loadFromIpfs(ipfsPassword);
  };

  const handleShowIpfsFlow = () => {
    setShowIpfsFlow(true);
    setHasKey(null);
    setJoinDone(false);
    setJoinError(null);
    setJoinCode("");
    getStoredSecretKey().then((k) => setHasKey(!!k)).catch(() => setHasKey(false));
    setError(null);
    setIpfsError(null);
    setIpfsPassword("");
  };

  const handleHideIpfsFlow = () => {
    setShowIpfsFlow(false);
    setIpfsError(null);
    setIpfsPassword("");
  };


  const joinErrorText = (error: string): string => {
    switch (error) {
      case "invalid_code": return t("keyJoin.invalid");
      case "not_found": return t("keyJoin.notFound");
      case "refused_other_account": return t("keyImport.refusedOtherAccount");
      default: return t("common.error");
    }
  };

  const submitJoinCode = async () => {
    if (joinBusy) return;
    setJoinBusy(true);
    setJoinError(null);
    try {
      const result = await receiveJoinCodeIos({
        input: joinCode,
        deviceKey: await getStoredSecretKey(),
        storeKey: setStoredSecretKey,
        kdf: joinKdfFromWebView(computeArgon2),
      });
      if (result.ok) {
        setHasKey(true);
        setJoinDone(true);
        setJoinCode("");
      } else {
        setJoinError(joinErrorText(result.error));
      }
    } catch {
      setJoinError(t("common.error"));
    } finally {
      setJoinBusy(false);
    }
  };

  const joinForm = joinDone ? (
    <Text style={s.subtitle}>{t("keyJoin.joined")}</Text>
  ) : (
    <>
      <TextInput
        style={s.input}
        value={joinCode}
        onChangeText={setJoinCode}
        autoCapitalize="characters"
        autoCorrect={false}
        editable={!joinBusy} />
      {joinError ? <Text style={s.errorText}>{joinError}</Text> : null}
      <ButtonPrimary
        label={t("keyJoin.joinButton")}
        onPress={submitJoinCode}
        loading={joinBusy}
        disabled={joinBusy || joinCode.replace(/[^A-Za-z0-9]/g, "").length < 20}
        style={{ marginTop: 12 }} />
    </>
  );

  if (showIpfsFlow) {
    return (
      <KeyboardAvoidingView
        style={s.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}>
        
        <ScrollView
          contentContainerStyle={s.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled">
          
          <FadeInView delay={0} translateY={10} style={s.full}>
            <BackButton label={t("common.back")} onPress={handleHideIpfsFlow} />
            <Text style={s.title}>{t("sync.loadFromIpfs")}</Text>
            <Text style={s.subtitle}>{t("unlock.loadFromIpfsSubtitle")}</Text>

            {hasKey === false || joinDone ?
            <View style={{ marginBottom: 20 }}>
              <Text style={s.subtitle}>{t("keyJoin.joinTitle")}</Text>
              {!joinDone ?
              <Text style={s.subtitle}>{t("keyJoin.joinIntro")}</Text> :
              null}
              {joinForm}
            </View>
            : null}

            <TextInput
              style={s.input}
              placeholder={t("common.masterPassword")}
              placeholderTextColor={C.textMuted}
              value={ipfsPassword}
              onChangeText={setIpfsPassword}
              secureTextEntry
              autoCapitalize="none"
              editable={!ipfsLoading} />
            

            {}
            {address &&
            <View style={s.walletInfo}>
                <Text style={s.walletText}>
                  Smart Account : {address.slice(0, 8)}...{address.slice(-6)}
                </Text>
              </View>
            }

            {nfcSupported &&
            <TouchableOpacity
              style={[s.secondaryBtn, { borderColor: C.accent }]}
              onPress={handleNfcConnect}
              disabled={ipfsLoading}>
              
                <Text style={[s.secondaryBtnText, { color: C.accent }]}>
                  {t("unlock.nfcConnectBtn")}
                </Text>
              </TouchableOpacity>
            }

            <ButtonPrimary
              label={
              ipfsLoadingStep === "signing" ?
              t("sync.waitingSignature") :
              ipfsLoadingStep === "loading" ?
              t("sync.downloading") :
              t("sync.loadFromIpfs")
              }
              onPress={handleLoadFromIpfsPress}
              loading={ipfsLoading}
              disabled={!ipfsPassword.trim()}
              style={{ marginTop: 12 }} />
            

            {ipfsError || error ?
            <Text style={s.errorText}>{ipfsError || error}</Text> :
            null}
          </FadeInView>
        </ScrollView>
      </KeyboardAvoidingView>);

  }


  const insets = useSafeAreaInsets();

  return (
    <KeyboardAvoidingView
      style={s.flex}
      behavior={Platform.OS === "ios" ? "padding" : undefined}>
      


      {}
      <TouchableOpacity
        style={[s.gearBtn, { top: insets.top }]}
        onPress={() => navigation.navigate("Settings")}
        hitSlop={{ top: 16, bottom: 16, left: 16, right: 16 }}>
        
        <IconSettings size={22} color={C.textMuted} />
      </TouchableOpacity>

      <ScrollView
        contentContainerStyle={s.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled">
        
        <FadeInView delay={reduceMotion ? 0 : 40} translateY={10} style={s.full}>
          <BackButton label={t("common.back")} onPress={onBack} />

          {}
          <View style={s.heroRow}>
            <View style={s.miniLogo}>
              <LogoShield size={38} />
            </View>
            <View>
              <Text style={s.title}>{t("unlock.unlockVault")}</Text>
              <Text style={s.subtitle}>{t("unlock.subtitle")}</Text>
            </View>
          </View>

          {error ? <Text style={s.errorText}>{error}</Text> : null}

          {deviceKeyAvailable && error ?
          <View style={s.deviceKeyEscape}>
              <Text style={s.deviceKeyHint}>{t("unlock.deviceKeyHint")}</Text>
              <TouchableOpacity
              style={s.linkBtn}
              onPress={handleDeviceKeyUnlock}
              disabled={loading || !password.trim()}>
              
                <Text style={s.linkBtnText}>{t("unlock.openWithDeviceKey")}</Text>
              </TouchableOpacity>
            </View> :
          null}

          {}
          {biometryType && hasStoredVault && (() => {
            const isFace = biometryType === "Face" || biometryType === "Iris";
            const bioLabel = isFace ? "Face Unlock" : "Fingerprint";
            return (
              <>
              <MethodCard
                  variant="recommended"
                  icon={
                  isFace ?
                  <ScanFace size={24} color={Glass.green} strokeWidth={1.6} /> :
                  <Fingerprint size={24} color={Glass.green} strokeWidth={1.6} />
                  }
                  title={t("sync.passkeyUnlock")}
                  description={`${bioLabel}, PIN`}
                  onPress={handleBiometricUnlock}
                  disabled={loading} />
                
              <Separator text={t("common.or").toUpperCase()} />
            </>);

          })()}

          <MethodCard
            variant="ghost"
            icon={<Smartphone size={20} color={C.textMuted} strokeWidth={1.8} />}
            title={t("keyJoin.joinTitle")}
            description={t("keyJoin.joinIntro")}
            collapsible>
            {joinForm}
          </MethodCard>

          {}
          {nfcSupported &&
          <MethodCard
            variant="ghost"
            icon={<Lock size={20} color={C.textMuted} strokeWidth={1.8} />}
            title={t("unlock.nfcUnlockBtn")}
            onPress={handleNfcConnect}
            disabled={loading} />

          }

          {}
          <MethodCard
            variant="ghost"
            icon={<KeyRound size={20} color={C.textMuted} strokeWidth={1.8} />}
            title={t("common.masterPassword")}
            collapsible
            initialExpanded={!biometryType}>
            
            <View style={s.unlockRow}>
              <TextInput
                style={[s.input, { flex: 1 }]}
                placeholder={t("common.masterPassword")}
                placeholderTextColor={C.textMuted}
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
                editable={!loading}
                returnKeyType="done"
                onSubmitEditing={handleUnlock} />
              
              <ButtonPrimary
                label={t("unlock.unlock")}
                onPress={handleUnlock}
                loading={loading}
                style={{ minWidth: 100 }} />
              
            </View>
          </MethodCard>

          {}
          <View style={s.secondaryLinks}>
            <TouchableOpacity
              style={s.linkBtn}
              onPress={() => navigation.navigate("SyncScanner" as any)}
              disabled={loading}>
              
              <Text style={s.linkBtnText}>{t("sync.scannerBtn")}</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={s.linkBtn}
              onPress={handleShowIpfsFlow}
              disabled={loading}>
              
              <Text style={s.linkBtnText}>{t("sync.loadFromIpfs")}</Text>
            </TouchableOpacity>

            {hasBackupPassword &&
            <View style={s.linkBtn}>
              
                <Text style={s.linkBtnText}>{t("backupPassword.recover")}</Text>
              </View>
            }
          </View>

        </FadeInView>
      </ScrollView>

      {}
      <Modal visible={showBioEnroll} transparent animationType="fade">
        <View style={s.modalOverlay}>
          <View style={s.modalCard}>
            <View style={s.modalHeader}>
              {biometryType === "Face" || biometryType === "Iris" ?
              <ScanFace size={22} color={Glass.green} /> :
              <Fingerprint size={22} color={Glass.green} />}
              <Text style={s.modalTitle}>{t("unlock.bioEnrollTitle")}</Text>
            </View>
            <Text style={s.modalDesc}>{t("unlock.bioEnrollDesc")}</Text>
            <TextInput
              style={s.modalInput}
              value={bioEnrollPwd}
              onChangeText={setBioEnrollPwd}
              secureTextEntry
              autoCapitalize="none"
              autoFocus
              placeholderTextColor={C.textMuted}
              placeholder={t("common.masterPassword")} />
            
            <View style={s.modalActions}>
              <TouchableOpacity
                style={s.modalBtnCancel}
                onPress={() => setShowBioEnroll(false)}>
                
                <Text style={s.modalBtnCancelText}>{t("common.cancel")}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={s.modalBtnConfirm}
                onPress={async () => {
                  if (!bioEnrollPwd.trim()) return;
                  setShowBioEnroll(false);
                  try {
                    await Keychain.setGenericPassword("vaultkeepr-passkey", bioEnrollPwd.trim(), {
                      service: "com.vaultkeeper.passkey",
                      accessControl: Keychain.ACCESS_CONTROL.BIOMETRY_CURRENT_SET,
                      accessible: Keychain.ACCESSIBLE.WHEN_PASSCODE_SET_THIS_DEVICE_ONLY
                    });
                    await unlock(bioEnrollPwd.trim(), deriveKeyPwdViaWebView);
                  } catch (e: any) {
                    setError(e.message || t("unlock.passkeyError"));
                  }
                  setBioEnrollPwd("");
                }}>
                
                <Text style={s.modalBtnConfirmText}>{t("nfcSetup.btnContinue")}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>);

}

const LockUnlockStyles = () => StyleSheet.create({
  flex: { flex: 1 },
  full: { width: "100%", gap: 10 },
  scrollContent: {
    paddingHorizontal: 24,
    paddingTop: 24,
    paddingBottom: 40,
    flexGrow: 1
  },
  gearBtn: {
    position: "absolute",
    right: 20,
    zIndex: 100,
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 22,
    backgroundColor: "rgba(255,255,255,0.05)"
  },
  heroRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    marginBottom: 16,
    marginTop: 8
  },
  miniLogo: {
    width: 50,
    height: 50,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(227,106,100,0.08)",
    borderWidth: 1,
    borderColor: "rgba(227,106,100,0.15)"
  },
  title: {
    fontSize: 22,
    fontWeight: "700",
    color: C.text,
    letterSpacing: -0.5
  },
  subtitle: {
    fontSize: 12,
    color: C.textMuted,
    marginTop: 2
  },
  errorText: {
    color: C.destructive,
    fontSize: 13,
    fontWeight: "600",
    textAlign: "center",
    backgroundColor: `${C.destructive}12`,
    padding: 12,
    borderRadius: R.md,
    borderWidth: 1,
    borderColor: `${C.destructive}22`
  },
  input: {
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: R.md,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
    color: C.text
  },
  unlockRow: {
    flexDirection: "row",
    gap: 8,
    alignItems: "stretch"
  },
  secondaryLinks: {
    alignItems: "center",
    gap: 10,
    marginTop: 8,
    paddingTop: 12
  },
  deviceKeyEscape: {
    alignItems: "center",
    gap: 6,
    marginTop: 8
  },
  deviceKeyHint: {
    fontSize: 11,
    lineHeight: 15,
    color: C.textMuted,
    textAlign: "center"
  },
  linkBtn: {
    paddingVertical: 4
  },
  linkBtnText: {
    fontSize: 12,
    color: C.textMuted,
    fontWeight: "500",
    textDecorationLine: "underline",
    textDecorationColor: C.textMuted
  },
  secondaryBtn: {
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: R.md,
    paddingVertical: 14,
    alignItems: "center"
  },
  secondaryBtnText: {
    color: C.textMuted,
    fontSize: 15,
    fontWeight: "600"
  },
  walletInfo: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.03)",
    padding: 12,
    borderRadius: R.md,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.05)"
  },
  walletText: {
    fontSize: 13,
    color: C.textMuted,
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace"
  },
  walletDisconnect: {
    color: C.textMuted,
    fontSize: 13,
    fontWeight: "600"
  },


  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "center",
    alignItems: "center",
    padding: 24
  },
  modalCard: {
    width: "100%",
    maxWidth: 340,
    backgroundColor: C.surface,
    borderRadius: 16,
    padding: 24,
    borderWidth: 1,
    borderColor: C.border
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginBottom: 12
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: C.text
  },
  modalDesc: {
    fontSize: 13,
    color: C.textMuted,
    textAlign: "center",
    marginBottom: 20,
    lineHeight: 19
  },
  modalInput: {
    backgroundColor: C.bg,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
    color: C.text,
    marginBottom: 20,
    textAlign: "center"
  },
  modalActions: {
    flexDirection: "row",
    gap: 12
  },
  modalBtnCancel: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: "center"
  },
  modalBtnCancelText: {
    fontSize: 15,
    fontWeight: "600",
    color: C.textMuted
  },
  modalBtnConfirm: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 10,
    backgroundColor: C.accent,
    alignItems: "center"
  },
  modalBtnConfirmText: {
    fontSize: 15,
    fontWeight: "700",
    color: "#fff"
  }
});