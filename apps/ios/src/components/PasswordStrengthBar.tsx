import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { calculatePasswordStrength, type PasswordStrengthLevel } from "@vaultkeepr/core";
import { C, useThemedStyles } from "../theme";

const COLORS: Record<PasswordStrengthLevel, string> = {
  weak: "#ef4444",
  medium: "#f59e0b",
  strong: "#10b981"
};

const SEGMENT_COUNT = 3;

interface Props {
  password: string;
  labels: {label: string;weak: string;medium: string;strong: string;};
}

export function PasswordStrengthBar({ password, labels }: Props) {
  const styles = useThemedStyles(() => PasswordStrengthBarStyles());
  if (!password || password.length === 0) return null;

  const result = calculatePasswordStrength(password);
  const filled =
  result.strength === "weak" ? 1 :
  result.strength === "medium" ? 2 : 3;
  const color = COLORS[result.strength];
  const strengthLabel =
  result.strength === "weak" ? labels.weak :
  result.strength === "medium" ? labels.medium : labels.strong;

  return (
    <View style={styles.container}>
      <View style={styles.track}>
        {Array.from({ length: SEGMENT_COUNT }).map((_, i) =>
        <View
          key={i}
          style={[
          styles.segment,
          i < filled ?
          { backgroundColor: color } :
          { backgroundColor: "rgba(255,255,255,0.08)" }]
          } />

        )}
      </View>
      <Text style={[styles.caption, { color }]}>
        {labels.label} : {strengthLabel}
      </Text>
    </View>);

}

const PasswordStrengthBarStyles = () => StyleSheet.create({
  container: {
    marginTop: 8,
    marginBottom: 4,
    gap: 6
  },
  track: {
    flexDirection: "row",
    gap: 4,
    height: 4,
    borderRadius: 2,
    overflow: "hidden"
  },
  segment: {
    flex: 1,
    borderRadius: 2
  },
  caption: {
    fontSize: 11,
    fontWeight: "600",
    letterSpacing: 0.3
  }
});