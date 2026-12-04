import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { C, useThemedStyles } from "../../theme";




export function Separator({ text = "OU" }: {text?: string;}) {
  const s = useThemedStyles(() => SeparatorStyles());
  return (
    <View style={s.container}>
      <View style={s.line} />
      <Text style={s.text}>{text}</Text>
      <View style={s.line} />
    </View>);

}

const SeparatorStyles = () => StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginVertical: 4
  },
  line: {
    flex: 1,
    height: 1,
    backgroundColor: "rgba(255,255,255,0.07)"
  },
  text: {
    fontSize: 11,
    fontWeight: "700",
    color: C.textMuted,
    letterSpacing: 0.6
  }
});