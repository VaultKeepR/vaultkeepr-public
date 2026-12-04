






import { useEffect, useRef } from "react";
import { AppState, type AppStateStatus } from "react-native";
import { useVault } from "../context/VaultContext";
import { markActive, isSessionExpired } from "../lib/sessionTtl";

export function useAutoLock() {
  const { vault, lock } = useVault();
  const appStateRef = useRef<AppStateStatus>(AppState.currentState);

  useEffect(() => {
    if (!vault) return;

    const subscription = AppState.addEventListener("change", async (nextState) => {
      const prevState = appStateRef.current;
      appStateRef.current = nextState;


      if (nextState === "background" || nextState === "inactive") {
        await markActive();
        return;
      }


      if (
      nextState === "active" && (
      prevState === "background" || prevState === "inactive"))
      {
        const expired = await isSessionExpired();
        if (expired) {
          lock();
        }
      }
    });

    return () => subscription.remove();
  }, [vault, lock]);
}