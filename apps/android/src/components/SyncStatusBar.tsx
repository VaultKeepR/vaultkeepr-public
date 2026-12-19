import React, { useEffect, useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  Animated,
  ActivityIndicator } from
"react-native";
import { useAutosave } from "../context/AutosaveContext";
import { useWallet } from "../context/WalletContext";
import { useLocale } from "../context/LocaleContext";
import { C, R, useThemedStyles } from "../theme";
import { IconAlertTriangle, IconCheck } from "./Icons";












export function SyncStatusBar() {
  const s = useThemedStyles(() => SyncStatusBarStyles());
  const { status, setStatus, errorMessage, backupStatus } = useAutosave();
  const { address } = useWallet();
  const { t } = useLocale();
  const opacity = useRef(new Animated.Value(0)).current;


  useEffect(() => {
    if (status === "synced") {
      const timer = setTimeout(() => {
        setStatus("idle");
      }, 2000);
      return () => clearTimeout(timer);
    }
  }, [status, setStatus]);



  const visible =
  status === "syncing" ||
  status === "synced" ||
  status === "error" ||
  backupStatus !== null;

  useEffect(() => {
    Animated.timing(opacity, {
      toValue: visible ? 1 : 0,
      duration: 250,
      useNativeDriver: true
    }).start();
  }, [visible, opacity]);

  if (!visible) return null;

  let bg: string = C.accentSoft;
  let textColor: string = C.accent;
  let label = t("sync.saving");
  let showSpinner = false;
  const effectiveStatus =
    status === "syncing" || status === "error" ? status :
    backupStatus === "failed" ? "error" :
    backupStatus === "pending" ? "syncing" :
    status === "synced" || backupStatus === "saved" ? "synced" : "idle";

  if (effectiveStatus === "syncing") {
    bg = C.accentSoft;
    textColor = C.accent;
    label = backupStatus === "pending" && status !== "syncing" ? t("sync.backupPending") : t("sync.saving");
    showSpinner = status === "syncing";
  } else if (effectiveStatus === "synced") {
    bg = "rgba(52,211,153,0.12)";
    textColor = "#34d399";
    label = backupStatus === "saved" && status !== "synced" ? t("sync.savedBanner") : t("sync.savedBanner");
  } else if (effectiveStatus === "error") {
    bg = "rgba(220,38,38,0.12)";
    textColor = C.destructive;
    label = errorMessage || (backupStatus === "failed" ? t("sync.backupFailed") : t("sync.saveErrorBanner"));
  }

  return (
    <Animated.View style={[s.bar, { backgroundColor: bg, opacity }]}>
      {showSpinner &&
      <ActivityIndicator size={12} color={textColor} style={{ marginRight: 6 }} />
      }
      {effectiveStatus === "error" &&
      <IconAlertTriangle size={12} color={textColor} style={{ marginRight: 6 }} />
      }
      {effectiveStatus === "synced" &&
      <View style={{ marginRight: 6 }}>
        <IconCheck size={12} color={textColor} />
      </View>
      }
      <Text style={[s.text, { color: textColor }]} numberOfLines={1}>
        {label}
      </Text>
    </Animated.View>);

}

const SyncStatusBarStyles = () => StyleSheet.create({
  bar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 7,
    paddingHorizontal: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(255,255,255,0.06)"
  },
  text: {
    fontSize: 12,
    fontWeight: "600",
    letterSpacing: 0.2
  }
});