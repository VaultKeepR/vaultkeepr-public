import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { Glass, useThemedStyles } from "../../theme";

type PillColor = "blue" | "purple" | "green";

interface PillBadgeProps {
  label: string;
  color: PillColor;
  small?: boolean;
}

const PILL_STYLES: Record<PillColor, {bg: string;border: string;text: string;}> = {
  blue: { bg: Glass.blueBg, border: Glass.blueBorder, text: "#93c5fd" },
  purple: { bg: Glass.purpleBg, border: Glass.purpleBorder, text: Glass.purple },
  green: { bg: "rgba(16,185,129,0.12)", border: "rgba(16,185,129,0.3)", text: "#6ee7b7" }
};




export function PillBadge({ label, color, small }: PillBadgeProps) {
  const s = useThemedStyles(() => PillBadgeStyles());
  const c = PILL_STYLES[color];
  return (
    <View style={[s.pill, small && s.pillSmall, { backgroundColor: c.bg, borderColor: c.border }]}>
      <Text style={[s.pillText, small && s.pillTextSmall, { color: c.text }]}>{label}</Text>
    </View>);

}

export function PillRow({ children, compact }: {children: React.ReactNode;compact?: boolean;}) {
  const s = useThemedStyles(() => PillBadgeStyles());
  return <View style={[s.row, compact && s.rowCompact]}>{children}</View>;
}

const PillBadgeStyles = () => StyleSheet.create({
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    paddingHorizontal: 14,
    paddingBottom: 14
  },
  rowCompact: {
    paddingHorizontal: 0,
    paddingBottom: 0
  },
  pill: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 99,
    borderWidth: 1
  },
  pillSmall: {
    paddingHorizontal: 7,
    paddingVertical: 2
  },
  pillText: {
    fontSize: 10,
    fontWeight: "600",
    letterSpacing: 0.4
  },
  pillTextSmall: {
    fontSize: 8,
    letterSpacing: 0.3
  }
});