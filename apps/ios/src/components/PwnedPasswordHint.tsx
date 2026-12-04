import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { useLocale } from "../context/LocaleContext";
import { usePwnedPasswordCheck } from "../hooks/usePwnedPasswordCheck";
import { C, useThemedStyles } from "../theme";

function interpolate(template: string, count: number): string {
  return template.replace(/\{\{count\}\}/g, String(count));
}

export function PwnedPasswordHint({ password }: {password: string;}) {
  const styles = useThemedStyles(() => PwnedPasswordHintStyles());
  const { t } = useLocale();
  const state = usePwnedPasswordCheck(password);

  const content = state.kind === "error" ?
  <Text style={styles.muted}>{t("pwnedPassword.checkFailed")}</Text> :
  state.kind === "pwned" ?
  <Text style={styles.danger}>{interpolate(t("pwnedPassword.found"), state.count)}</Text> :
  null;

  if (!content && !password) return null;

  return <View style={styles.wrapper}>{content}</View>;
}

const PwnedPasswordHintStyles = () => StyleSheet.create({
  wrapper: {
    minHeight: 22,
    marginBottom: 2
  },
  muted: {
    fontSize: 12,
    color: C.textMuted
  },
  danger: {
    fontSize: 12,
    color: "#f87171",
    fontWeight: "600"
  }
});