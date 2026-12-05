import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { PASSAGE_ENABLED } from "@vaultkeepr/smart-account";
import { useVault } from "../context/VaultContext";
import { useLocale } from "../context/LocaleContext";
import { C, useThemedStyles } from "../theme";

/**
 * Status line on the main screen: this device has no account key and the account has moved to
 * a key (keyPassage.ts). Shown only while the passage is enabled.
 */
export function PassageReadOnlyLine() {
  const s = useThemedStyles(() => PassageReadOnlyStyles());
  const { passageState } = useVault();
  const { t } = useLocale();
  if (!PASSAGE_ENABLED || passageState?.kind !== "pair_required") return null;
  return (
    <View style={s.bar}>
      <Text style={s.text}>{t("keyPassage.readOnly")}</Text>
    </View>);
}

const PassageReadOnlyStyles = () => StyleSheet.create({
  bar: {
    paddingVertical: 7,
    paddingHorizontal: 16,
    backgroundColor: "rgba(220,38,38,0.12)",
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(255,255,255,0.06)"
  },
  text: {
    fontSize: 12,
    fontWeight: "600",
    color: C.destructive,
    textAlign: "center"
  }
});
