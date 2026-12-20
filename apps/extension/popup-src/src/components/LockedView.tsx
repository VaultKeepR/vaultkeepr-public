import { useState, useEffect, useRef } from "react";
import type { VaultEntry } from "../types";
import { LandingScreen } from "./locked/LandingScreen";
import { CreateVaultScreen } from "./locked/CreateVaultScreen";
import { UnlockScreen } from "./locked/UnlockScreen";
import { LoadingScreen } from "./locked/LoadingScreen";
import { checkVaultExistsLocalAsync } from "../lib/vaultDetection";

export type LockScreen = "loading" | "landing" | "create" | "unlock";

interface LockedViewProps {
  setLocked: (locked: boolean) => Promise<void>;
  setEntries: (entries: VaultEntry[]) => Promise<void>;
  hasLocalBackup?: boolean;

  onScreenChange?: (screen: LockScreen) => void;
}

export function LockedView({ setLocked, setEntries, hasLocalBackup, onScreenChange }: LockedViewProps) {






  const deviceSyncTabRef = useRef(
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("vk-flow") === "device-sync"
  );
  const [screen, setScreen] = useState<LockScreen>(deviceSyncTabRef.current ? "unlock" : "loading");
  const resolvedRef = useRef(deviceSyncTabRef.current);

  const resolveTo = (s: LockScreen) => {
    if (resolvedRef.current) return;
    resolvedRef.current = true;
    setScreen(s);
  };

  useEffect(() => {
    let mounted = true;
    (async () => {
      const found = await checkVaultExistsLocalAsync();
      if (!mounted || resolvedRef.current) return;
      if (found) {
        resolveTo("unlock");
        return;
      }



      if (hasLocalBackup === false) {
        resolveTo("landing");
      }
    })();
    return () => {
      mounted = false;
    };
  }, [hasLocalBackup]);





  useEffect(() => {
    if (screen !== "loading") return;
    // The initial false value is not authoritative: wait for the local vault
    // check (which recognizes PRF credentials/backup keys) before showing landing.
    if (hasLocalBackup === true) resolveTo("unlock");
  }, [hasLocalBackup, screen]);




  useEffect(() => {
    if (screen === "loading") return;
    if (hasLocalBackup === true && screen === "landing") {
      setScreen("unlock");
    }
  }, [hasLocalBackup, screen]);


  useEffect(() => {
    if (screen !== "loading") onScreenChange?.(screen);
  }, [screen, onScreenChange]);

  if (screen === "loading") return <LoadingScreen />;

  switch (screen) {
    case "landing":
      return (
        <LandingScreen
          onNavigate={setScreen}
          hasLocalBackup={hasLocalBackup} />);


    case "create":
      return (
        <CreateVaultScreen
          onBack={() => setScreen("landing")}
          hasLocalBackup={hasLocalBackup}
          setLocked={setLocked}
          setEntries={setEntries} />);


    case "unlock":
      return (
        <UnlockScreen
          onBack={() => setScreen("landing")}
          setLocked={setLocked}
          setEntries={setEntries}
          hasLocalBackup={hasLocalBackup} />);


  }
}