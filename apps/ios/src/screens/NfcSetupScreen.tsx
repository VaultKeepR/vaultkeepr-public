import { logger } from "@vaultkeepr/logger";
import React, { useState } from "react";
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ActivityIndicator, Alert } from "react-native";
import * as Keychain from "react-native-keychain";
import "react-native-get-random-values";
import { useNfc } from "../context/NfcContext";
import { useVault } from "../context/VaultContext";
import { useLocale } from "../context/LocaleContext";
import { C, shadows, useThemedStyles } from "../theme";
import { useNavigation } from "@react-navigation/native";
import { encryptNfcPayload, generateNfcDeviceSecret } from "@vaultkeepr/core";
import { bytesToHex } from "@noble/hashes/utils.js";
import { useSecureScreen } from "../hooks/useSecureScreen";

const NFC_KEYCHAIN_SERVICE = "com.vaultkeeper.nfc";
const NFC_DEVICE_SECRET_KEY = "nfc_device_secret";

export default function NfcSetupScreen() {
  const s = useThemedStyles(() => NfcSetupStyles());
  const { isSupported, isScanning, writeNfcSeed } = useNfc();
  useSecureScreen();
  const { getMasterPasswordForSync } = useVault();
  const { t } = useLocale();
  const navigation = useNavigation();
  const goBack = () => navigation.goBack();

  const [pin, setPin] = useState("");
  const [step, setStep] = useState<"pin" | "write">("pin");

  const handleNext = async () => {
    if (pin.length < 4) {
      Alert.alert(t("nfcSetup.errorTitle"), t("nfcSetup.errorPinShort"));
      return;
    }


    try {
      const LocalAuthentication = await import("expo-local-authentication");
      const hasHardware = await LocalAuthentication.hasHardwareAsync();
      const isEnrolled = await LocalAuthentication.isEnrolledAsync();

      if (hasHardware && isEnrolled) {
        const auth = await LocalAuthentication.authenticateAsync({
          promptMessage: t("nfcSetup.promptFaceId"),
          fallbackLabel: t("nfcSetup.promptFallback")
        });
        if (auth.success) {
          setStep("write");
        }
        return;
      }
    } catch {

    }
    setStep("write");
  };

  const generateAndWriteSeed = async () => {
    const password = await getMasterPasswordForSync();
    if (!password) {
      Alert.alert(t("nfcSetup.errorTitle"), t("nfcSetup.errorNoPassword"));
      return;
    }

    try {

      const deviceSecret = generateNfcDeviceSecret();



      const keychainData = JSON.stringify({
        secret: bytesToHex(deviceSecret),
        pin
      });
      await Keychain.setGenericPassword(
        NFC_DEVICE_SECRET_KEY,
        keychainData,
        {
          service: NFC_KEYCHAIN_SERVICE,
          accessControl: Keychain.ACCESS_CONTROL.BIOMETRY_CURRENT_SET_OR_DEVICE_PASSCODE,
          accessible: Keychain.ACCESSIBLE.WHEN_UNLOCKED_THIS_DEVICE_ONLY
        }
      );


      const encryptedPayload = encryptNfcPayload(password, deviceSecret, pin);
      logger.debug(`[NfcSetup] Password length: ${password.length}, payload length: ${encryptedPayload.length}`);


      const success = await writeNfcSeed(encryptedPayload, t("nfcSetup.promptNfcScan"));
      if (success) {
        Alert.alert(t("nfcSetup.successTitle"), t("nfcSetup.successDesc"));
        goBack();
      }
    } catch (e: any) {
      logger.error("[NfcSetup] Error:", e);
      Alert.alert(t("nfcSetup.errorTitle"), e.message || t("nfcSetup.errorWriteFailed"));
    }
  };

  if (!isSupported) {
    return (
      <View style={s.container}>
        <Text style={s.title}>{t("nfcSetup.notSupportedTitle")}</Text>
        <Text style={s.desc}>{t("nfcSetup.notSupportedDesc")}</Text>
      </View>);

  }

  return (
    <View style={s.container}>
      <Text style={s.title}>{t("nfcSetup.title")}</Text>
      <Text style={s.notice}>{t("nfcSetup.deviceOnlyNotice")}</Text>
      
      {step === "pin" &&
      <View style={s.center}>
          <Text style={s.desc}>{t("nfcSetup.pinDesc")}</Text>
          <TextInput
          style={s.input}
          value={pin}
          onChangeText={setPin}
          keyboardType="number-pad"
          secureTextEntry
          maxLength={6}
          placeholder={t("nfcSetup.pinPlaceholder")}
          placeholderTextColor={C.textMuted} />
        
          <TouchableOpacity style={s.btn} onPress={handleNext}>
            <Text style={s.btnText}>{t("nfcSetup.btnContinue")}</Text>
          </TouchableOpacity>
        </View>
      }

      {step === "write" &&
      <View style={s.center}>
          <Text style={s.desc}>{t("nfcSetup.writeDesc")}</Text>
          <TouchableOpacity
          style={[s.btn, { backgroundColor: isScanning ? C.border : C.accent }]}
          onPress={generateAndWriteSeed}
          disabled={isScanning}>
          
            {isScanning ? <ActivityIndicator color="#fff" /> : <Text style={s.btnText}>{t("nfcSetup.btnWrite")}</Text>}
          </TouchableOpacity>
        </View>
      }
    </View>);

}

const NfcSetupStyles = () => StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg, padding: 24, justifyContent: "center" },
  center: { alignItems: "center" },
  title: { fontSize: 24, fontWeight: "700", color: C.text, marginBottom: 12, textAlign: "center" },
  notice: { fontSize: 13, color: C.textMuted, textAlign: "center", marginBottom: 20, lineHeight: 18, paddingHorizontal: 8 },
  desc: { fontSize: 15, color: C.textMuted, textAlign: "center", marginBottom: 32, lineHeight: 22 },
  input: {
    width: "100%", height: 54, borderRadius: 12, backgroundColor: C.surface,
    borderWidth: 1, borderColor: C.border, color: C.text, fontSize: 18,
    textAlign: "center", marginBottom: 24, letterSpacing: 8
  },
  btn: {
    width: "100%", paddingVertical: 16, borderRadius: 12, backgroundColor: C.accent,
    alignItems: "center", ...shadows.primaryBtn
  },
  btnText: { fontSize: 16, fontWeight: "700", color: "#fff" }
});