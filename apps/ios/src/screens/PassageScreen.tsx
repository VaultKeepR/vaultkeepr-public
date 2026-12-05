import React, { useEffect, useRef, useState } from "react";
import { Text, StyleSheet, ScrollView, TouchableOpacity } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useVault } from "../context/VaultContext";
import { useLocale } from "../context/LocaleContext";
import { ButtonPrimary } from "../components/ButtonPrimary";
import { C, useThemedStyles } from "../theme";

type Phase = "idle" | "running" | "done" | "failed";

/** How long the success text stays on screen before the unlock continues. */
const DONE_DELAY_MS = 1500;

/**
 * Offered once, after a password unlock on a key-less device whose account can still pass to a key
 * (keyPassage.ts). Create runs the passage. Later continues the unlock unchanged. Nothing is deleted.
 */
export default function PassageScreen() {
  const s = useThemedStyles(() => PassageStyles());
  const { t } = useLocale();
  const { runKeyPassage, setViewState } = useVault();
  const [phase, setPhase] = useState<Phase>("idle");
  const busyRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timerRef.current) clearTimeout(timerRef.current);
  }, []);

  const continueUnlock = () => setViewState("list");

  const create = async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setPhase("running");
    try {
      const result = await runKeyPassage();
      if (result.status === "moved") {
        setPhase("done");
        timerRef.current = setTimeout(continueUnlock, DONE_DELAY_MS);
      } else {
        // Already moved, nothing to pass, or already keyed: the refreshed state decides the main screen.
        continueUnlock();
      }
    } catch {
      setPhase("failed");
    } finally {
      busyRef.current = false;
    }
  };

  const busy = phase === "running";

  return (
    <SafeAreaView style={s.container}>
      <ScrollView contentContainerStyle={s.content}>
        <Text style={s.title}>{t("keyPassage.title")}</Text>
        <Text style={s.body}>{t("keyPassage.intro")}</Text>
        <Text style={s.body}>{t("keyPassage.unchanged")}</Text>
        <Text style={s.body}>{t("keyPassage.otherDevices")}</Text>
        {phase === "done" && <Text style={s.success}>{t("keyPassage.done")}</Text>}
        {phase === "failed" && <Text style={s.error}>{t("keyPassage.failed")}</Text>}
        <ButtonPrimary
          label={t("keyPassage.create")}
          onPress={create}
          loading={busy}
          disabled={phase === "done"}
          style={s.primary} />
        <TouchableOpacity
          onPress={continueUnlock}
          disabled={busy || phase === "done"}
          accessibilityRole="button"
          style={s.later}>
          <Text style={s.laterText}>{t("keyPassage.later")}</Text>
        </TouchableOpacity>
        <Text style={s.hint}>{t("keyPassage.laterHint")}</Text>
      </ScrollView>
    </SafeAreaView>);
}

const PassageStyles = () => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: C.bg
  },
  content: {
    padding: 24,
    paddingTop: 48,
    gap: 16
  },
  title: {
    fontSize: 22,
    fontWeight: "700",
    color: C.text
  },
  body: {
    fontSize: 15,
    lineHeight: 22,
    color: C.textMuted
  },
  success: {
    fontSize: 14,
    color: "#34d399"
  },
  error: {
    fontSize: 14,
    color: C.destructive
  },
  primary: {
    marginTop: 8
  },
  later: {
    alignItems: "center",
    paddingVertical: 12
  },
  laterText: {
    fontSize: 15,
    fontWeight: "600",
    color: C.accent
  },
  hint: {
    fontSize: 12,
    color: C.textMuted,
    textAlign: "center"
  }
});

