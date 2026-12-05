import React, { useMemo } from "react";
import { Text, StyleSheet, type TextStyle } from "react-native";
import { C, useThemedStyles } from "../theme";









interface ColoredPasswordProps {
  text: string;
  style?: TextStyle;
}

type Segment = {text: string;type: "letter" | "digit" | "special";};

function segmentPassword(password: string): Segment[] {
  const segments: Segment[] = [];
  for (const char of password) {
    const type = /\d/.test(char) ?
    "digit" :
    /[^a-zA-Z0-9]/.test(char) ?
    "special" :
    "letter";


    const last = segments[segments.length - 1];
    if (last && last.type === type) {
      last.text += char;
    } else {
      segments.push({ text: char, type });
    }
  }
  return segments;
}

export function ColoredPassword({ text, style }: ColoredPasswordProps) {
  const s = useThemedStyles(() => ColoredPasswordStyles());
  const segments = useMemo(() => segmentPassword(text), [text]);

  return (
    <Text style={[s.base, style]}>
      {segments.map((seg, i) =>
      <Text
        key={i}
        style={[
        s.base,
        seg.type === "digit" && s.digit,
        seg.type === "special" && s.special]
        }>
        
          {seg.text}
        </Text>
      )}
    </Text>);

}

const ColoredPasswordStyles = () => StyleSheet.create({
  base: {
    fontFamily: "monospace",
    fontSize: 16,
    letterSpacing: 1.5,
    color: "#ffffff"
  },
  digit: {
    color: C.accent
  },
  special: {
    color: "#f97316"
  }
});