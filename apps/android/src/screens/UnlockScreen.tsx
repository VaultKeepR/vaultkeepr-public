import { logger } from "@vaultkeepr/logger";
import React, { useEffect, useState, useCallback } from "react";
import { ActivityIndicator, StyleSheet, View, Text } from "react-native";
import * as Keychain from "react-native-keychain";
import { SafeAreaView } from "react-native-safe-area-context";
import { useVault } from "../context/VaultContext";
import { useDeviceSecurity } from "../hooks/useDeviceSecurity";
import { useSecureScreen } from "../hooks/useSecureScreen";
import { C, useThemedStyles } from "../theme";
import { AlertTriangle } from "lucide-react-native";
import { useLocale } from "../context/LocaleContext";
import { LockLanding } from "../components/lock/LockLanding";
import { LockCreate } from "../components/lock/LockCreate";
import { LockUnlock } from "../components/lock/LockUnlock";
import { FadeInView } from "../components/FadeInView";

type LockScreen = "landing" | "create" | "unlock";

export default function UnlockScreen() {
  const styles = useThemedStyles(() => UnlockStyles());
  const { hasStoredVault, refreshHasStoredVault } = useVault();
  useSecureScreen();
  const { isCompromised } = useDeviceSecurity();
  const { t } = useLocale();

  const [checkingVault, setCheckingVault] = useState(true);
  const [biometryType, setBiometryType] = useState<string | null>(null);
  const [screen, setScreen] = useState<LockScreen>("landing");
  // Set by the "Restore a backup" entry: the create screen opens the file picker on mount.
  const [autoImport, setAutoImport] = useState(false);
  const [userDismissed, setUserDismissed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [_, type] = await Promise.all([
      refreshHasStoredVault(),
      Keychain.getSupportedBiometryType()]
      );
      if (!cancelled) {
        setCheckingVault(false);
        logger.debug("[VK] getSupportedBiometryType =>", JSON.stringify(type));
        setBiometryType(type ?? null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [refreshHasStoredVault]);



  useEffect(() => {
    if (
    !checkingVault &&
    hasStoredVault &&
    screen === "landing" &&
    !userDismissed)
    {
      setScreen("unlock");
    }
  }, [checkingVault, hasStoredVault, screen, userDismissed]);

  if (checkingVault) {
    return (
      <SafeAreaView style={styles.safe}>
        <FadeInView delay={0} translateY={6} style={styles.loading}>
          <ActivityIndicator color={C.accent} size="large" />
        </FadeInView>
      </SafeAreaView>);

  }

  return (
    <SafeAreaView style={styles.safe}>
      {isCompromised &&
      <View style={styles.jailbreakWarning}>
          <AlertTriangle size={14} color="#fbbf24" />
          <Text style={styles.jailbreakText}>
            {t("security.deviceCompromised")}
          </Text>
        </View>
      }
      {screen === "landing" &&
      <LockLanding
        onNavigate={setScreen}
        hasStoredVault={hasStoredVault}
        onRestore={() => { setAutoImport(true); setScreen("create"); }} />
      }
      {screen === "create" &&
      <LockCreate
        onBack={() => {
          setUserDismissed(true);
          setAutoImport(false);
          setScreen("landing");
        }}
        autoImport={autoImport}
        biometryType={biometryType}
        hasStoredVault={hasStoredVault} />

      }
      {screen === "unlock" &&
      <LockUnlock
        onBack={() => {
          setUserDismissed(true);
          setScreen("landing");
        }}
        biometryType={biometryType}
        hasStoredVault={hasStoredVault} />

      }
    </SafeAreaView>);

}

const UnlockStyles = () => StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: C.bg
  },
  loading: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center"
  },
  jailbreakWarning: {
    backgroundColor: "rgba(239, 68, 68, 0.15)",
    borderBottomWidth: 1,
    borderBottomColor: "rgba(239, 68, 68, 0.3)",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 16
  },
  jailbreakText: {
    color: "#ef4444",
    fontSize: 13,
    fontWeight: "600",
    textAlign: "center"
  }
});