import React from "react";
import { TouchableOpacity, Text, StyleSheet } from "react-native";
import { ChevronLeft } from "lucide-react-native";
import { C, useThemedStyles } from "../../theme";

interface BackButtonProps {
  label: string;
  onPress: () => void;
}




export function BackButton({ label, onPress }: BackButtonProps) {
  const s = useThemedStyles(() => BackButtonStyles());
  return (
    <TouchableOpacity
      style={s.btn}
      onPress={onPress}
      hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
      activeOpacity={0.7}>
      
      <ChevronLeft size={16} color={C.textMuted} strokeWidth={2.5} />
      <Text style={s.text}>{label}</Text>
    </TouchableOpacity>);

}

const BackButtonStyles = () => StyleSheet.create({
  btn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    alignSelf: "flex-start",
    marginBottom: 8
  },
  text: {
    fontSize: 13,
    fontWeight: "500",
    color: C.textMuted
  }
});