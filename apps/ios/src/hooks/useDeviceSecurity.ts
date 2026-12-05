












import { logger } from "@vaultkeepr/logger";
import { useEffect, useRef, useCallback } from "react";
import { AppState, AppStateStatus } from "react-native";
import * as Application from "expo-application";
import {
  refreshJailbreakStatus,
  getCachedJailbreakStatus } from
"../lib/deviceSecurity";


let ScreenCapture: typeof import("expo-screen-capture") | null = null;

// The .demo build exists for store-listing screenshots: capture stays allowed.
const IS_DEMO_BUILD = (Application.applicationId || "").endsWith(".demo");

async function getScreenCapture() {
  if (!ScreenCapture) {
    try {
      ScreenCapture = await import("expo-screen-capture");
    } catch {

    }
  }
  return ScreenCapture;
}

export function useDeviceSecurity() {
  const isCompromised = useRef<boolean>(getCachedJailbreakStatus() ?? false);
  const isProtected = useRef(false);
  const appState = useRef(AppState.currentState);


  useEffect(() => {
    refreshJailbreakStatus().then((compromised) => {
      isCompromised.current = compromised;
      if (compromised) {
        logger.warn(
          "[DeviceSecurity] Jailbreak/root detected on this device"
        );
      }
    });
  }, []);




  useEffect(() => {
    const handleAppState = (next: AppStateStatus) => {
      if (appState.current.match(/inactive|background/) && next === "active") {
        if (isProtected.current && !IS_DEMO_BUILD) {
          getScreenCapture().then((sc) => {
            sc?.preventScreenCaptureAsync().catch(() => {});
          });
        }
      }
      appState.current = next;
    };
    const sub = AppState.addEventListener("change", handleAppState);
    return () => sub.remove();
  }, []);

  const protectScreen = useCallback(async () => {
    if (IS_DEMO_BUILD) return;
    isProtected.current = true;
    try {
      const sc = await getScreenCapture();
      if (sc) {
        await sc.preventScreenCaptureAsync();
      }
    } catch {

    }
  }, []);

  const unprotectScreen = useCallback(async () => {
    isProtected.current = false;
    try {
      const sc = await getScreenCapture();
      if (sc) {
        await sc.allowScreenCaptureAsync();
      }
    } catch {

    }
  }, []);

  return {

    isCompromised: isCompromised.current,

    protectScreen,

    unprotectScreen,

    isScreenProtected: isProtected.current
  };
}