import { logger } from "@vaultkeepr/logger";
import React, { useState, useEffect, useCallback } from "react";
import { StatusBar } from "expo-status-bar";
import { useColorScheme } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { NavigationContainer, DefaultTheme, DarkTheme } from "@react-navigation/native";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { VaultProvider } from "./context/VaultContext";
import { PremiumProvider } from "./context/PremiumContext";
import { WalletProvider } from "./context/WalletContext";
import { Argon2Provider, useArgon2 } from "./sync/Argon2WebView";
import { NfcProvider } from "./context/NfcContext";
import { AutosaveProvider } from "./context/AutosaveContext";
import { DemoProvider } from "./context/DemoContext";
import { IpfsAutosave } from "./sync/IpfsAutosave";
import { CidPoller } from "./sync/CidPoller";
import { RootNavigator } from "./navigation/RootNavigator";
import { useNavigationBridge } from "./navigation/useNavigationBridge";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { setArgon2Provider } from "@vaultkeepr/core";
import { ThemeContext, setActivePalette, darkPalette, lightPalette, useTheme, THEME_STORAGE_KEY, type ThemeMode } from "./theme";


function ThemeProvider({ children }: {children: React.ReactNode;}) {
  const [saved, setSaved] = useState<ThemeMode | null>(null);
  const system = useColorScheme() === "dark" ? "dark" : "light";
  const mode: ThemeMode = saved ?? (system === "dark" ? "dark" : "light");
  const activePalette = mode === "light" ? lightPalette : darkPalette;





  setActivePalette(activePalette);

  useEffect(() => {
    AsyncStorage.getItem(THEME_STORAGE_KEY).then((v) => {
      setSaved(v === "light" ? "light" : "dark");
    }).catch(() => setSaved("dark"));
  }, []);

  const setMode = useCallback((m: ThemeMode) => {
    setSaved(m);
    AsyncStorage.setItem(THEME_STORAGE_KEY, m).catch(() => {});
  }, []);

  const toggle = useCallback(() => {
    setMode(mode === "dark" ? "light" : "dark");
  }, [mode, setMode]);

  return (
    <ThemeContext.Provider
      value={{ mode, isDark: mode === "dark", palette: activePalette, setMode, toggle, loaded: saved !== null }}>
      
      {children}
    </ThemeContext.Provider>);

}






function Argon2Bridge({ children }: {children: React.ReactNode;}) {
  const { computeArgon2, ready } = useArgon2();
  useEffect(() => {
    if (ready) {
      setArgon2Provider(computeArgon2);
      logger.debug("[Argon2Bridge] Argon2WebView registered as global provider (64MB)");
    }
  }, [ready, computeArgon2]);
  return <>{children}</>;
}






function VaultKeepRTheme() {
  const { isDark } = useTheme();
  const base = isDark ? DarkTheme : DefaultTheme;
  return {
    ...base,
    dark: isDark,
    colors: {
      ...base.colors,
      primary: "#d44d4d",
      background: isDark ? "#0f0a0a" : "#f6f3f0",
      card: isDark ? "#1a1212" : "#ffffff",
      text: isDark ? "#f5eeee" : "#1c1414",
      border: isDark ? "rgba(245, 238, 238, 0.08)" : "rgba(20, 10, 10, 0.1)",
      notification: "#d44d4d"
    }
  };
}





function NavigationBridge({ children }: {children: React.ReactNode;}) {
  useNavigationBridge();
  return <>{children}</>;
}

function AppRoot() {
  const { isDark } = useTheme();
  const navTheme = VaultKeepRTheme();

  return (
    <ErrorBoundary>
      <SafeAreaProvider>
        <Argon2Provider>
          <Argon2Bridge>
          <NfcProvider>
            <WalletProvider>
                <VaultProvider>
                  <AutosaveProvider>
                    <DemoProvider>
                    <PremiumProvider>
                      <NavigationContainer theme={navTheme}>
                        <StatusBar style={isDark ? "light" : "dark"} />
                        <IpfsAutosave />
                        <CidPoller />
                        <NavigationBridge>
                          <RootNavigator />
                        </NavigationBridge>
                      </NavigationContainer>
                    </PremiumProvider>
                    </DemoProvider>
                  </AutosaveProvider>
                </VaultProvider>
            </WalletProvider>
          </NfcProvider>
          </Argon2Bridge>
        </Argon2Provider>
      </SafeAreaProvider>
    </ErrorBoundary>);

}

export function AppProviders() {
  return (
    <ThemeProvider>
      <AppRoot />
    </ThemeProvider>);

}