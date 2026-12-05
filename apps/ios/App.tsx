import React, { Suspense, useEffect, useRef } from "react";
import { View, StyleSheet, ActivityIndicator, Animated } from "react-native";
import * as SplashScreen from "expo-splash-screen";
import { LocaleProvider } from "./src/context/LocaleContext";
import { C } from "./src/theme";

const AppProviders = React.lazy(() =>
import("./src/AppProviders").then((m) => ({ default: m.AppProviders }))
);

function LoadingFallback() {
  const opacity = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(opacity, { toValue: 1, duration: 380, useNativeDriver: true }).start();
  }, [opacity]);
  return (
    <Animated.View style={[styles.loading, { opacity }]}>
      <ActivityIndicator size="large" color={C.text} />
    </Animated.View>);

}

export default function App() {
  useEffect(() => {
    SplashScreen.hideAsync();
  }, []);

  return (
    <View style={styles.root}>
      <LocaleProvider>
        <Suspense fallback={<LoadingFallback />}>
          <AppProviders />
        </Suspense>
      </LocaleProvider>
    </View>);

}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#0f0a0a" },
  loading: { flex: 1, justifyContent: "center", alignItems: "center" }
});