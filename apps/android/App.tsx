import React, { Suspense, useEffect } from "react";
import { View, StyleSheet, ImageBackground } from "react-native";
import * as SplashScreen from "expo-splash-screen";
import { LocaleProvider } from "./src/context/LocaleContext";

const AppProviders = React.lazy(() =>
import("./src/AppProviders").then((m) => ({ default: m.AppProviders }))
);

// Same branded launch image as the iOS native splash (app.json `splash.image`,
// resizeMode "cover"). Android 12+ exposes no full-screen splash through the
// system API (icon + solid background only), so the Suspense fallback carries
// the design while the provider tree lazy-loads. The logo, app name and slogan
// are baked into the asset — no strings to validate here.
function LoadingFallback() {
  return (
    <ImageBackground
      source={require("./assets/splash-bg.png")}
      resizeMode="cover"
      style={styles.splash}
    />);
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
  splash: { flex: 1, backgroundColor: "#150d0d" }
});