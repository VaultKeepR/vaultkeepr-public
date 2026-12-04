



















import { useEffect } from "react";
import { useDeviceSecurity } from "./useDeviceSecurity";

export function useSecureScreen(): void {
  const { protectScreen, unprotectScreen } = useDeviceSecurity();
  useEffect(() => {
    protectScreen();
    return () => {
      unprotectScreen();
    };
  }, [protectScreen, unprotectScreen]);
}