import { logger } from "@vaultkeepr/logger";
import React, { useState, useEffect, useRef, useCallback } from "react";
import { View, Text, StyleSheet, Alert, TouchableOpacity, ActivityIndicator, type AlertButton } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { RootStackParamList } from "../navigation/RootNavigator";
import { ChevronLeft, Check, QrCode } from "lucide-react-native";
import { useLocale } from "../context/LocaleContext";
import { useVault } from "../context/VaultContext";
import { usePremium } from "../context/PremiumContext";
import QRCode from "react-native-qrcode-svg";
import { useSecureScreen } from "../hooks/useSecureScreen";
import { C } from "../theme";
import {
  openBiometricSettings,
  resolvePostImportBiometricNotice,
  type PostImportBiometricNotice
} from "../lib/postImportBiometric";
import {
  generatePairKeypair,
  derivePairSecret,
  decryptFromPair,
  parsePairPayload,
  buildPairUri,
  type PairKeypair,
  type PairPayload } from
"@vaultkeepr/core";

type Props = NativeStackScreenProps<RootStackParamList, "PairReceive">;

const API_BASE = "https://app.vaultkeepr.xyz";

export default function PairReceiveScreen({ navigation }: Props) {
  const { t } = useLocale();
  useSecureScreen();
  const { unlockWithVault } = useVault();
  const { activateLicenseKey: activateKey } = usePremium();

  const [qrUri, setQrUri] = useState<string | null>(null);
  const [status, setStatus] = useState<"loading" | "waiting" | "received" | "error" | "expired">("loading");
  const [secondsLeft, setSecondsLeft] = useState(300);
  const [error, setError] = useState<string | null>(null);

  const keypairRef = useRef<PairKeypair | null>(null);
  const sessionIdRef = useRef<string | null>(null);
  const expiresAtRef = useRef(0);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const countdownRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const cleanup = useCallback(() => {
    if (pollRef.current) clearInterval(pollRef.current);
    if (countdownRef.current) clearInterval(countdownRef.current);
    pollRef.current = null;
    countdownRef.current = null;
  }, []);

  const startSession = useCallback(async () => {
    cleanup();
    setStatus("loading");
    setError(null);

    try {
      const keypair = generatePairKeypair();
      keypairRef.current = keypair;


      const res = await fetch(`${API_BASE}/api/pair`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          publicKeyHex: keypair.publicKeyHex,
          deviceName: "Mobile App"
        })
      });
      if (!res.ok) throw new Error("Failed to create session");
      const { sessionId, expiresAt } = await res.json();

      sessionIdRef.current = sessionId;
      expiresAtRef.current = expiresAt;

      const uri = buildPairUri(sessionId, keypair.publicKeyHex);
      setQrUri(uri);
      setStatus("waiting");
      setSecondsLeft(Math.max(0, Math.floor((expiresAt - Date.now()) / 1000)));


      countdownRef.current = setInterval(() => {
        const remaining = Math.max(0, Math.floor((expiresAtRef.current - Date.now()) / 1000));
        setSecondsLeft(remaining);
        if (remaining <= 0) {
          cleanup();
          setStatus("expired");
        }
      }, 1000);


      pollRef.current = setInterval(async () => {
        try {
          const pollRes = await fetch(`${API_BASE}/api/pair/${sessionId}/status`);
          if (pollRes.status === 404 || pollRes.status === 410) {
            cleanup();
            setStatus("expired");
            return;
          }
          if (!pollRes.ok) return;
          const data = await pollRes.json();

          if (data.completed && data.sourcePublicKeyHex && data.encryptedPayload) {
            cleanup();


            const sharedSecret = derivePairSecret(keypair.privateKey, data.sourcePublicKeyHex);
            const json = decryptFromPair(data.encryptedPayload, sharedSecret);
            const payload = parsePairPayload(json);

            setStatus("received");


            if (payload.secretKey) {
              const { setStoredSecretKey } = await import("../storage/secretKeyStorage");
              await setStoredSecretKey(payload.secretKey);
            }

            let biometricNotice: PostImportBiometricNotice | null = null;
            if (payload.vault && payload.masterPassword) {
              await unlockWithVault(
                payload.vault as any,
                payload.masterPassword,
                undefined,
                { offerBiometric: true }
              );
              biometricNotice = await resolvePostImportBiometricNotice(t);
            }


            let licenseWarning: string | null = null;
            if (payload.licenseKey && activateKey) {
              try {
                const result = await activateKey(payload.licenseKey);
                if (result.ok) {
                  logger.debug("[PairReceive] License auto-activated:", payload.licenseKey.slice(0, 10));
                } else {
                  licenseWarning = `${t("premiumAlerts.licenseInvalid") || "Licence non activée"} : ${result.error ?? ""}`.trim();
                }
              } catch (e) {
                logger.error("[PairReceive] License activation error:", e);
                licenseWarning = t("premiumAlerts.licenseInvalid") || "Licence non activée";
              }
            }

            const baseSuccess = t("pair.success") || "Vault synchronized!";
            const withBiometric = biometricNotice ? `${baseSuccess}\n\n${biometricNotice.message}` : baseSuccess;
            const alertButtons: AlertButton[] = [];
            if (biometricNotice?.kind === "setup") {
              alertButtons.push({
                text: t("postImportReenroll.action"),
                onPress: () => {
                  void openBiometricSettings();
                  navigation.goBack();
                }
              });
            }
            alertButtons.push({ text: "OK", onPress: () => navigation.goBack() });
            Alert.alert(
              biometricNotice?.kind === "setup"
                ? t("postImportReenroll.titleBiometric")
                : (t("common.success") || "Success"),
              licenseWarning ? `${withBiometric}\n\n${licenseWarning}` : withBiometric,
              alertButtons
            );
          }
        } catch {

        }
      }, 1500);
    } catch (err: any) {
      setStatus("error");
      setError(err?.message || "Unknown error");
    }
  }, [cleanup, unlockWithVault, activateKey, navigation, t]);

  useEffect(() => {
    startSession();
    return cleanup;
  }, [startSession, cleanup]);

  const formatTime = (s: number) => {
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return `${m}:${sec.toString().padStart(2, "0")}`;
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => {cleanup();navigation.goBack();}}>
          <ChevronLeft size={24} color={C.accent} />
        </TouchableOpacity>
        <Text style={styles.title}>{t("pair.receiveTitle") || "Receive from Web"}</Text>
        <View style={{ width: 44 }} />
      </View>

      <View style={styles.content}>
        {status === "loading" &&
        <ActivityIndicator size="large" color={C.accent} />
        }

        {status === "waiting" && qrUri &&
        <>
            <View style={styles.iconRow}>
              <QrCode size={24} color="#60a5fa" />
              <Text style={styles.subtitle}>
                {t("pair.receiveScanInstructions") || "Scan this QR from VaultKeepR on your computer"}
              </Text>
            </View>

            <View style={styles.qrContainer}>
              <QRCode value={qrUri} size={220} backgroundColor="#fff" color="#000" />
            </View>

            <View style={[styles.timerBadge, secondsLeft < 60 && styles.timerBadgeUrgent]}>
              <ActivityIndicator size="small" color="#60a5fa" />
              <Text style={styles.timerLabel}>
                {t("pair.waitingForDevice") || "Waiting for connection..."}
              </Text>
              <Text style={[styles.timerValue, secondsLeft < 60 && styles.timerValueUrgent]}>
                {formatTime(secondsLeft)}
              </Text>
            </View>
          </>
        }

        {status === "received" &&
        <View style={styles.successContainer}>
            <View style={styles.successIcon}>
              <Check size={32} color="#34d399" />
            </View>
            <Text style={styles.successText}>
              {t("pair.success") || "Vault synchronized!"}
            </Text>
          </View>
        }

        {status === "expired" &&
        <View style={styles.centerColumn}>
            <Text style={styles.expiredText}>
              {t("pair.expired") || "Session expired."}
            </Text>
            <TouchableOpacity style={styles.retryBtn} onPress={startSession}>
              <Text style={styles.retryBtnText}>
                {t("pair.retry") || "Generate new QR"}
              </Text>
            </TouchableOpacity>
          </View>
        }

        {status === "error" &&
        <View style={styles.centerColumn}>
            <Text style={styles.errorText}>{error || t("common.error")}</Text>
            <TouchableOpacity style={styles.retryBtn} onPress={startSession}>
              <Text style={styles.retryBtnText}>
                {t("common.retry") || "Retry"}
              </Text>
            </TouchableOpacity>
          </View>
        }
      </View>
    </SafeAreaView>);

}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0f0a0a" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12
  },
  backBtn: { width: 44, height: 44, justifyContent: "center" },
  title: { fontSize: 18, fontWeight: "600", color: "#fff" },
  content: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
    gap: 24
  },
  iconRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 16
  },
  subtitle: {
    fontSize: 14,
    color: "rgba(255,255,255,0.7)",
    flex: 1,
    lineHeight: 20
  },
  qrContainer: {
    backgroundColor: "#fff",
    borderRadius: 20,
    padding: 20,
    alignItems: "center",
    justifyContent: "center"
  },
  timerBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: "rgba(255,255,255,0.04)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.06)"
  },
  timerBadgeUrgent: {
    backgroundColor: "rgba(239,68,68,0.1)",
    borderColor: "rgba(239,68,68,0.2)"
  },
  timerLabel: { fontSize: 12, color: "rgba(255,255,255,0.6)", flex: 1 },
  timerValue: { fontSize: 14, fontWeight: "700", fontFamily: "monospace", color: "#fff" },
  timerValueUrgent: { color: "#ef4444" },
  successContainer: { alignItems: "center", gap: 14 },
  successIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: "rgba(16,185,129,0.15)",
    alignItems: "center",
    justifyContent: "center"
  },
  successText: { fontSize: 16, fontWeight: "600", color: "#34d399" },
  centerColumn: { alignItems: "center", gap: 14 },
  expiredText: { fontSize: 14, color: "rgba(255,255,255,0.6)", textAlign: "center" },
  errorText: { fontSize: 13, color: "#ef4444", textAlign: "center" },
  retryBtn: {
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: C.accentSoft,
    borderWidth: 1,
    borderColor: "rgba(227,106,100,0.3)"
  },
  retryBtnText: { fontSize: 14, fontWeight: "600", color: C.accent }
});