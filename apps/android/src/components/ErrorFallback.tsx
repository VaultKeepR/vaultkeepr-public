import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { useLocale } from "../context/LocaleContext";

export function ErrorFallback({ error }: {error: Error;}) {
  const { t } = useLocale();
  return (
    <View style={s.container}>
      <Text style={s.title}>{t("errorBoundary.title")}</Text>
      <Text style={s.msg}>{error.message}</Text>
      {__DEV__ && error.stack ?
      <Text style={s.stack} numberOfLines={20}>
          {error.stack}
        </Text> :
      null}
    </View>);

}

const s = StyleSheet.create({
  container: { flex: 1, padding: 24, backgroundColor: "#150d0d", justifyContent: "center" },
  title: { fontSize: 18, fontWeight: "600", color: "#d64545", marginBottom: 8 },
  msg: { fontSize: 14, color: "#f0e6e6", marginBottom: 16 },
  stack: { fontSize: 11, color: "#9e8585", fontFamily: "monospace" }
});