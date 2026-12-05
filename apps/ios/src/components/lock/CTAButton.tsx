import React from "react";
import { TouchableOpacity, View, Text, StyleSheet, type ViewStyle } from "react-native";
import { ChevronRight } from "lucide-react-native";
import { C, useThemedStyles } from "../../theme";

interface CTAButtonProps {
  icon: React.ReactNode;
  label: string;
  onPress: () => void;
  variant: "primary" | "secondary";
  disabled?: boolean;
  style?: ViewStyle;
}




export function CTAButton({ icon, label, onPress, variant, disabled, style }: CTAButtonProps) {
  const s = useThemedStyles(() => CTAButtonStyles());
  const isPrimary = variant === "primary";

  return (
    <TouchableOpacity
      style={[s.cta, isPrimary ? s.ctaPrimary : s.ctaSecondary, disabled && s.disabled, style]}
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.8}>
      
      <View style={[s.iconBox, isPrimary ? s.iconAccent : s.iconMuted]}>
        {icon}
      </View>
      <Text style={s.label}>{label}</Text>
      <ChevronRight size={16} color="rgba(255,255,255,0.4)" strokeWidth={2} />
    </TouchableOpacity>);

}

const CTAButtonStyles = () => StyleSheet.create({
  cta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    width: "100%",
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 14,
    borderWidth: 1
  },
  ctaPrimary: {
    backgroundColor: "rgba(227,106,100,0.18)",
    borderColor: "rgba(227,106,100,0.35)"
  },
  ctaSecondary: {
    backgroundColor: "rgba(255,255,255,0.04)",
    borderColor: "rgba(255,255,255,0.08)"
  },
  disabled: {
    opacity: 0.5
  },

  iconBox: {
    width: 34,
    height: 34,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1
  },
  iconAccent: {
    backgroundColor: "rgba(227,106,100,0.15)",
    borderColor: "rgba(227,106,100,0.2)"
  },
  iconMuted: {
    backgroundColor: "rgba(255,255,255,0.06)",
    borderColor: "rgba(255,255,255,0.06)"
  },

  label: {
    flex: 1,
    fontSize: 14,
    fontWeight: "600",
    color: "#fff"
  }
});