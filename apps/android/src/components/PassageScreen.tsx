import React, { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { C, R, useThemedStyles } from "../theme";
import { useLocale } from "../context/LocaleContext";

interface PassageScreenProps {
  onCreate: () => Promise<void>;
  onLater: () => void;
  onDone: () => void;
}

/** Offer to create the account's secret key. Rendered only when PASSAGE_ENABLED (see VaultContext). */
export function PassageScreen({ onCreate, onLater, onDone }: PassageScreenProps) {
  const { t } = useLocale();
  const s = useThemedStyles(() => PassageStyles());
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!done) return;
    const id = setTimeout(onDone, 1500);
    return () => clearTimeout(id);
  }, [done, onDone]);

  const handleCreate = async () => {
    setBusy(true);
    setFailed(false);
    try {
      await onCreate();
      setDone(true);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={s.overlay} accessibilityViewIsModal>
      <View style={s.card}>
        <Text style={s.title}>{t("keyPassage.title")}</Text>
        {done ? (
          <Text style={s.body}>{t("keyPassage.done")}</Text>
        ) : (
          <>
            <Text style={s.body}>{t("keyPassage.intro")}</Text>
            <Text style={s.body}>{t("keyPassage.unchanged")}</Text>
            <Text style={s.body}>{t("keyPassage.otherDevices")}</Text>
            {failed ? <Text style={s.error}>{t("keyPassage.failed")}</Text> : null}
            <TouchableOpacity style={s.primary} onPress={handleCreate} disabled={busy} accessibilityRole="button">
              {busy ? <ActivityIndicator color={C.bg} /> : <Text style={s.primaryText}>{t("keyPassage.create")}</Text>}
            </TouchableOpacity>
            <TouchableOpacity style={s.secondary} onPress={onLater} disabled={busy} accessibilityRole="button">
              <Text style={s.secondaryText}>{t("keyPassage.later")}</Text>
            </TouchableOpacity>
            <Text style={s.hint}>{t("keyPassage.laterHint")}</Text>
          </>
        )}
      </View>
    </View>
  );
}

/** Shown on the main screen when this device cannot write: the account has moved. */
export function PassageReadOnlyLine() {
  const { t } = useLocale();
  const s = useThemedStyles(() => PassageStyles());
  return (
    <View style={s.readOnlyBar} accessibilityRole="alert">
      <Text style={s.readOnlyText}>{t("keyPassage.readOnly")}</Text>
    </View>
  );
}

function PassageStyles() {
  return StyleSheet.create({
    overlay: {
      ...StyleSheet.absoluteFillObject,
      backgroundColor: "rgba(0,0,0,0.6)",
      justifyContent: "center",
      padding: 24,
      zIndex: 50,
    },
    card: {
      backgroundColor: C.surface,
      borderRadius: R.lg,
      borderWidth: 1,
      borderColor: C.border,
      padding: 20,
      gap: 12,
    },
    title: { color: C.text, fontSize: 18, fontWeight: "600" },
    body: { color: C.text, fontSize: 14, lineHeight: 20 },
    hint: { color: C.textMuted, fontSize: 12 },
    error: { color: C.destructive, fontSize: 13 },
    primary: {
      backgroundColor: C.accent,
      borderRadius: R.md,
      paddingVertical: 12,
      alignItems: "center",
    },
    primaryText: { color: C.bg, fontWeight: "600" },
    secondary: { paddingVertical: 10, alignItems: "center" },
    secondaryText: { color: C.textMuted },
    readOnlyBar: {
      backgroundColor: C.surface,
      borderBottomWidth: 1,
      borderColor: C.border,
      paddingHorizontal: 16,
      paddingVertical: 8,
    },
    readOnlyText: { color: C.destructive, fontSize: 13 },
  });
}
