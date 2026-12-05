import React from "react";
import { TouchableOpacity, Text, Alert, StyleSheet } from "react-native";
import { C, useThemedStyles } from "../theme";

export function FragmentHint({ text, title }: {text: string;title: string;}) {
  const styles = useThemedStyles(() => FragmentHintStyles());
  return (
    <TouchableOpacity
      onPress={() => Alert.alert(title, text)}
      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
      accessibilityRole="button"
      accessibilityLabel={text}
      style={styles.wrap}>
      <Text style={styles.mark}>?</Text>
    </TouchableOpacity>);

}

const FragmentHintStyles = () => StyleSheet.create({
  wrap: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: "center",
    justifyContent: "center"
  },
  mark: {
    fontSize: 13,
    fontWeight: "600",
    color: C.accent
  }
});