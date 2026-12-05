import { Alert } from "react-native";
import { logger } from "@vaultkeepr/logger";




export function showSafeError(
err: unknown,
title: string,
body: string,
context = "op")
: void {
  if (typeof __DEV__ !== "undefined" && __DEV__) {
    logger.warn(`[UX] ${context} failed:`, err instanceof Error ? err.message : String(err));
  }
  Alert.alert(title, body);
}