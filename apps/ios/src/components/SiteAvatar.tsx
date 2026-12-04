import React from "react";
import { View, Text, StyleSheet } from "react-native";

export function extractDomain(url: string): string {
  try {
    const raw = url.startsWith("http") ? url : `https://${url}`;
    return new URL(raw).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

const BRAND_COLORS = [
"#5469D4", "#0EA5A4", "#B45309", "#BE185D", "#059669",
"#7C3AED", "#DB2777", "#D97706", "#2563EB", "#16A34A",
"#DC2626", "#0891B2", "#4F46E5", "#CA8A04", "#9333EA"];


function colorForDomain(domain: string): string {
  let hash = 0;
  for (let i = 0; i < domain.length; i++) {
    hash = hash * 31 + domain.charCodeAt(i) >>> 0;
  }
  return BRAND_COLORS[hash % BRAND_COLORS.length];
}

export function SiteAvatar({
  url,
  title,
  size = 32




}: {url?: string;title: string;size?: number;}) {
  const domain = url ? extractDomain(url) : "";
  const letter = (title[0] ?? "?").toUpperCase();
  const color = url ? colorForDomain(domain) : "#6B7280";
  const radius = Math.max(4, Math.round(size * 0.125));
  return (
    <View
      style={[
      styles.wrap,
      { width: size, height: size, borderRadius: radius, backgroundColor: `${color}14` }]
      }>
      
      <Text style={[styles.letter, { color, fontSize: Math.max(10, Math.round(size * 0.5)) }]}>
        {letter}
      </Text>
    </View>);

}

const styles = StyleSheet.create({
  wrap: {
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden"
  },
  letter: {
    fontWeight: "700"
  }
});

export default SiteAvatar;