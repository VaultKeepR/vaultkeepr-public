import React from "react";
import { TouchableOpacity, Text, StyleSheet, ActivityIndicator, ViewStyle, TextStyle } from "react-native";
import { C, R, shadows, useThemedStyles } from "../theme";

interface ButtonPrimaryProps {
  onPress: () => void;
  label: string;
  loading?: boolean;
  disabled?: boolean;
  style?: ViewStyle;
  textStyle?: TextStyle;
}

export function ButtonPrimary({ onPress, label, loading, disabled, style, textStyle }: ButtonPrimaryProps) {
  const s = useThemedStyles(() => ButtonPrimaryStyles());
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled || loading}
      activeOpacity={0.8}
      style={[s.container, style, (disabled || loading) && s.disabled]}>

      {loading ?
      <ActivityIndicator color="#fff" /> :

      <Text style={[s.text, textStyle]}>{label}</Text>
      }
    </TouchableOpacity>);
}

const ButtonPrimaryStyles = () => StyleSheet.create({
  container: {
    height: 54,
    borderRadius: R.md,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: C.accent,
    ...shadows.primaryBtn
  },
  text: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "700",
    letterSpacing: 0.5
  },
  disabled: {
    opacity: 0.6
  }
});
