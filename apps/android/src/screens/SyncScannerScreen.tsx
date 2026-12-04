import React, { useState, useEffect, useCallback, useRef } from "react";
import { AlertButton, Linking, Platform, View, Text, StyleSheet, Alert, TouchableOpacity, ActivityIndicator } from "react-native";
import { CameraView, Camera } from "expo-camera";
import { SafeAreaView } from "react-native-safe-area-context";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { RootStackParamList } from "../navigation/RootNavigator";
import { C } from "../theme";
import { ChevronLeft } from "lucide-react-native";
import { useLocale } from "../context/LocaleContext";
import { useVault } from "../context/VaultContext";
import { useWallet } from "../context/WalletContext";
import { usePremium } from "../context/PremiumContext";
import { useSecureScreen } from "../hooks/useSecureScreen";
import { logger } from "@vaultkeepr/logger";
import {
  isPairUri,
  isPairSendUri,
  parsePairUri,
  parsePairSendUri,
  generatePairKeypair,
  derivePairSecret,
  encryptForPair,
  buildPairPayload,
  decryptFromPair,
  parsePairPayload,
  type PairPayload } from
"@vaultkeepr/core";

type Props = NativeStackScreenProps<RootStackParamList, "SyncScanner">;

const API_BASE = "https://app.vaultkeepr.xyz";

type BiometricNotice = { kind: "enabled"; message: string } | { kind: "setup"; message: string };

type Translate = (key: string) => string;

async function resolveBiometricMethod(t: Translate): Promise<{ available: boolean; label: string }> {
  try {
    const LocalAuthentication = await import("expo-local-authentication");
    const hasHardware = await LocalAuthentication.hasHardwareAsync();
    const isEnrolled = await LocalAuthentication.isEnrolledAsync();
    if (hasHardware && isEnrolled) {
      const types = await LocalAuthentication.supportedAuthenticationTypesAsync();
      if (types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION)) {
        return { available: true, label: Platform.OS === "ios" ? t("pair.biometricFaceId") : t("pair.biometricFaceUnlock") };
      }
      if (types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT)) {
        return { available: true, label: Platform.OS === "ios" ? t("pair.biometricTouchId") : t("pair.biometricFingerprint") };
      }
      if (types.includes(LocalAuthentication.AuthenticationType.IRIS)) {
        return { available: true, label: t("pair.biometricIris") };
      }
    }
  } catch {}
  return { available: false, label: t("pair.biometricGeneric") };
}

async function resolveBiometricNotice(t: Translate): Promise<BiometricNotice | null> {
  try {
    const { isBiometricPrefEnabled } = await import("../storage/vaultStorage");
    const [prefEnabled, biometric] = await Promise.all([
      isBiometricPrefEnabled(),
      resolveBiometricMethod(t)
    ]);
    if (prefEnabled && biometric.available) {
      return { kind: "enabled", message: t("pair.biometricEnabledNotice").replace("{method}", biometric.label) };
    }
    return { kind: "setup", message: t("pair.biometricSetupNotice").replace("{method}", biometric.label) };
  } catch {
    return null;
  }
}

function openBiometricSettings(): void {
  if (Platform.OS === "android") {
    Linking.sendIntent("android.settings.SECURITY_SETTINGS").catch(() => {});
  } else {
    Linking.openSettings().catch(() => {});
  }
}

export default function SyncScannerScreen({ navigation }: Props) {
  const { t } = useLocale();
  useSecureScreen();
  const [hasPermission, setHasPermission] = useState<boolean | null>(null);
  const [scanned, setScanned] = useState(false);
  const scannedRef = useRef(false);
  const [processing, setProcessing] = useState(false);
  const [processingLabel, setProcessingLabel] = useState("");
  const { vault, masterPassword, getMasterPasswordForSync, unlockWithVault } = useVault();
  const { address, setAddress } = useWallet();
  const { licenseKey, activateLicenseKey } = usePremium();

  useEffect(() => {
    (async () => {
      const { status } = await Camera.requestCameraPermissionsAsync();
      setHasPermission(status === "granted");
    })();
  }, []);


  const handleVaultPairing = useCallback(async (data: string) => {
    const parsed = parsePairUri(data);
    if (!parsed) {
      Alert.alert(t("common.error"), t("sync.scannerFormatError"));
      scannedRef.current = false;setScanned(false);
      return;
    }


    const pwd = masterPassword || (await getMasterPasswordForSync());
    if (!vault || !pwd) {
      Alert.alert(
        t("common.error"),
        t("syncAlerts.faceIdRequired") || "Déverrouillez votre vault d'abord"
      );
      scannedRef.current = false;setScanned(false);
      return;
    }


    Alert.alert(
      t("pair.confirmSend") || "Envoyer le vault ?",
      t("pair.confirmSendDesc") || "Votre vault chiffré sera envoyé de façon sécurisée à l'autre appareil.",
      [
      {
        text: t("common.cancel") || "Annuler",
        style: "cancel",
        onPress: () => {scannedRef.current = false;setScanned(false);}
      },
      {
        text: t("pair.sendVault") || "Envoyer",
        onPress: async () => {
          setProcessing(true);
          setProcessingLabel(t("pair.transferring") || "Transfert en cours...");
          try {

            const keypair = generatePairKeypair();


            const sharedSecret = derivePairSecret(
              keypair.privateKey,
              parsed.publicKeyHex
            );


            const { getStoredSecretKey } = await import("../storage/secretKeyStorage");
            const syncSecretKey = await getStoredSecretKey();


            const payload = buildPairPayload(
              vault,
              pwd,
              "password",
              address || undefined,
              licenseKey || undefined,
              syncSecretKey || undefined
            );


            const encrypted = encryptForPair(
              JSON.stringify(payload),
              sharedSecret
            );


            const res = await fetch(`${API_BASE}/api/pair/${parsed.sessionId}`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                sourcePublicKeyHex: keypair.publicKeyHex,
                encryptedPayload: encrypted
              })
            });

            if (!res.ok) {
              const err = await res.json().catch(() => ({}));
              throw new Error(err.error || "Failed to send vault");
            }

            Alert.alert(
              t("common.success") || "Succès",
              t("pair.success") || "Vault synchronisé avec succès !",
              [{ text: "OK", onPress: () => navigation.goBack() }]
            );
          } catch (e: any) {
            Alert.alert(t("common.error"), e?.message || t("sync.transferFailed"));
            scannedRef.current = false;setScanned(false);
          } finally {
            setProcessing(false);
            setProcessingLabel("");
          }
        }
      }]

    );
  }, [vault, masterPassword, getMasterPasswordForSync, address, navigation, t]);


  const handleReceiveFromSend = useCallback(async (data: string) => {
    const parsed = parsePairSendUri(data);
    if (!parsed) {
      Alert.alert(t("common.error"), t("sync.scannerFormatError"));
      scannedRef.current = false;setScanned(false);
      return;
    }

    setProcessing(true);
    setProcessingLabel(t("pair.accepting") || "Connexion...");

    try {

      logger.debug("[SyncScanner] generating keypair...");
      let keypair;
      try {
        keypair = generatePairKeypair();
        logger.debug("[SyncScanner] keypair OK, pubKey:", keypair.publicKeyHex.substring(0, 20) + "...");
      } catch (kpErr: any) {
        logger.error("[SyncScanner] keypair generation FAILED:", kpErr?.message, kpErr?.stack);
        throw kpErr;
      }

      logger.debug("[SyncScanner] POSTing accept to", `${API_BASE}/api/pair/${parsed.sessionId}/accept`);
      const acceptRes = await fetch(`${API_BASE}/api/pair/${parsed.sessionId}/accept`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ receiverPublicKeyHex: keypair.publicKeyHex })
      });
      logger.debug("[SyncScanner] accept response:", acceptRes.status);
      if (!acceptRes.ok) {
        const err = await acceptRes.json().catch(() => ({}));
        throw new Error(err.error || "Failed to accept session");
      }

      setProcessingLabel(t("pair.waitingForVault") || "En attente du vault...");


      const maxPollTime = 60_000;
      const pollInterval = 1500;
      const startTime = Date.now();

      const pollForPayload = (): Promise<PairPayload> =>
      new Promise((resolve, reject) => {
        const timer = setInterval(async () => {
          if (Date.now() - startTime > maxPollTime) {
            clearInterval(timer);
            reject(new Error("Timeout — no vault received"));
            return;
          }
          try {
            const res = await fetch(`${API_BASE}/api/pair/${parsed.sessionId}/status`);
            if (res.status === 404 || res.status === 410) {
              clearInterval(timer);
              reject(new Error("Session expired"));
              return;
            }
            if (!res.ok) return;
            const data = await res.json();
            if (data.completed && data.sourcePublicKeyHex && data.encryptedPayload) {
              clearInterval(timer);
              const sharedSecret = derivePairSecret(
                keypair.privateKey,
                data.sourcePublicKeyHex
              );
              const json = decryptFromPair(data.encryptedPayload, sharedSecret);
              const payload = parsePairPayload(json);
              resolve(payload);
            }
          } catch {

          }
        }, pollInterval);
      });

      const payload = await pollForPayload();

      setProcessingLabel(t("pair.importing") || "Import du vault...");


      if (payload.secretKey) {
        try {
          const { setStoredSecretKey } = await import("../storage/secretKeyStorage");
          await setStoredSecretKey(payload.secretKey);
          logger.debug("[SyncScanner] SecretKey stored ");
        } catch (skErr: any) {
          logger.error("[SyncScanner] SecretKey storage FAILED:", skErr?.message || skErr);
        }
      }


      if (payload.walletAddress) {
        try {
          const syncStorage = await import("../storage/syncStorage");
          await syncStorage.setStoredWalletAddress(payload.walletAddress);
          logger.debug("[SyncScanner] Wallet address stored:", payload.walletAddress.slice(0, 12));
        } catch {}
      }


      let biometricNotice: BiometricNotice | null = null;
      if (payload.vault && payload.masterPassword) {
        const rawVault = payload.vault as any;
        const normalizedVault = {
          version: rawVault.version ?? 1,
          createdAt: rawVault.createdAt ?? new Date().toISOString(),
          entries: rawVault.entries ?? [],
          folders: rawVault.folders ?? [],
          documents: rawVault.documents ?? [],
          cloudFiles: rawVault.cloudFiles ?? [],
          cloudFolders: rawVault.cloudFolders ?? []
        };
        logger.debug("[SyncScanner] importing vault:", normalizedVault.entries.length, "entries");
        await unlockWithVault(normalizedVault as any, payload.masterPassword);


        try {
          const { initIdentityFromPassword } = await import("@vaultkeepr/smart-account");
          const { address: newAddr } = await initIdentityFromPassword(
            payload.masterPassword,
            payload.secretKey || undefined
          );
          logger.debug("[SyncScanner] Identity re-initialized address:", newAddr.slice(0, 12));
          const syncStorage = await import("../storage/syncStorage");
          await syncStorage.setStoredWalletAddress(newAddr);
          await setAddress(newAddr);
        } catch (idErr: any) {
          logger.error("[SyncScanner] Identity re-init failed:", idErr?.message || idErr);
        }

        biometricNotice = await resolveBiometricNotice(t);
      }


      if (payload.licenseKey && activateLicenseKey) {
        logger.debug("[SyncScanner] licenseKey received:", payload.licenseKey.slice(0, 12) + "...");
        try {
          const result = await activateLicenseKey(payload.licenseKey);
          logger.debug("[SyncScanner] License activation:", JSON.stringify(result));
          if (!result.ok) {


            logger.debug("[SyncScanner] Storing license locally despite server rejection");
            const premiumLib = await import("../lib/premium");
            await premiumLib.setStoredLicenseKey(payload.licenseKey);
          }
        } catch (e: any) {
          logger.error("[SyncScanner] License activation error:", e?.message || e);

          const premiumLib = await import("../lib/premium");
          await premiumLib.setStoredLicenseKey(payload.licenseKey);
        }
      } else {
        logger.debug("[SyncScanner] No licenseKey in payload");
      }

      const successMessage = biometricNotice
        ? `${t("pair.success") || "Vault reçu avec succès !"}\n\n${biometricNotice.message}`
        : t("pair.success") || "Vault reçu avec succès !";
      const alertButtons: AlertButton[] = [];
      if (biometricNotice?.kind === "setup") {
        alertButtons.push({
          text: t("pair.biometricSettingsAction"),
          onPress: () => {
            openBiometricSettings();
            navigation.reset({ index: 0, routes: [{ name: "MainTabs" }] });
          }
        });
      }
      alertButtons.push({
        text: "OK",
        onPress: () => {
            navigation.reset({ index: 0, routes: [{ name: "MainTabs" }] });
          }
      });
      Alert.alert(
        t("common.success") || "Succès",
        successMessage,
        alertButtons
      );
    } catch (e: any) {
      Alert.alert(t("common.error"), e?.message || t("sync.receiveFailed"));
      scannedRef.current = false;setScanned(false);
    } finally {
      setProcessing(false);
      setProcessingLabel("");
    }
  }, [navigation, t, unlockWithVault, setAddress, activateLicenseKey]);


  const handleBarCodeScanned = async ({ type, data }: {type: string;data: string;}) => {

    if (scannedRef.current) return;
    scannedRef.current = true;
    setScanned(true);
    logger.debug("[SyncScanner] scanned:", { type, data: data.substring(0, 80), isPairSend: isPairSendUri(data), isPair: isPairUri(data) });


    if (isPairSendUri(data)) {
      logger.debug("[SyncScanner] → handleReceiveFromSend");
      await handleReceiveFromSend(data);
      return;
    }


    if (isPairUri(data)) {
      logger.debug("[SyncScanner] → handleVaultPairing");
      await handleVaultPairing(data);
      return;
    }


    if (data.startsWith("wc:")) {
      Alert.alert(t("common.error"), t("sync.walletConnectDeprecated"));
      scannedRef.current = false;setScanned(false);
      return;
    }


    Alert.alert(t("common.error"), t("sync.scannerFormatError"));
    setTimeout(() => {scannedRef.current = false;setScanned(false);}, 2000);
  };

  if (hasPermission === null) {
    return <View style={styles.container} />;
  }
  if (hasPermission === false) {
    return (
      <View style={styles.container}>
        <Text style={styles.text}>{t("sync.scannerAccessDenied")}</Text>
      </View>);

  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <ChevronLeft size={24} color={C.accent} />
        </TouchableOpacity>
        <Text style={styles.title}>{t("sync.scannerTitle")}</Text>
        <View style={{ width: 44 }} />
      </View>

      <View style={styles.cameraContainer}>
        <CameraView
          style={StyleSheet.absoluteFillObject}
          onBarcodeScanned={scanned ? undefined : handleBarCodeScanned}
          barcodeScannerSettings={{
            barcodeTypes: ["qr"]
          }} />
        
        
        <View style={styles.overlay}>
          <View style={styles.scanTarget} />
          <Text style={styles.hintText}>
            {t("pair.scanHint") || "Scannez un QR VaultKeepR"}
          </Text>
        </View>

        {processing &&
        <View style={styles.processingOverlay}>
            <ActivityIndicator size="large" color={C.accent} />
            <Text style={styles.processingText}>{processingLabel || t("sync.inProgress")}</Text>
          </View>
        }
      </View>

      {}
      <TouchableOpacity
        style={styles.receiveBtn}
        onPress={() => navigation.navigate("PairReceive" as any)}
        activeOpacity={0.7}>
        
        <Text style={styles.receiveBtnText}>
          {t("pair.receiveTitle") || "Receive from Web"}
        </Text>
      </TouchableOpacity>
    </SafeAreaView>);

}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bgSubtle },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12
  },
  backBtn: { width: 44, height: 44, justifyContent: "center" },
  title: { fontSize: 18, fontWeight: "600", color: "#fff" },
  cameraContainer: { flex: 1, overflow: "hidden", borderRadius: 24, margin: 16 },
  text: { color: "#fff", textAlign: "center", marginTop: 40 },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.5)"
  },
  scanTarget: {
    width: 250,
    height: 250,
    borderWidth: 2,
    borderColor: C.accent,
    backgroundColor: "transparent",
    borderRadius: 24
  },
  hintText: {
    marginTop: 20,
    color: "rgba(255,255,255,0.7)",
    fontSize: 13,
    textAlign: "center",
    paddingHorizontal: 32
  },
  processingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(15,10,10,0.9)",
    alignItems: "center",
    justifyContent: "center"
  },
  processingText: {
    color: "#fff",
    marginTop: 16,
    fontSize: 16,
    fontWeight: "500"
  },
  receiveBtn: {
    marginHorizontal: 24,
    marginBottom: 16,
    paddingVertical: 14,
    borderRadius: 14,
    backgroundColor: "rgba(96,165,250,0.12)",
    borderWidth: 1,
    borderColor: "rgba(96,165,250,0.25)",
    alignItems: "center"
  },
  receiveBtnText: {
    fontSize: 14,
    fontWeight: "600",
    color: C.accent
  }
});