import React, { createContext, useContext, useState, useEffect } from "react";
import { Platform } from "react-native";
import { initNfc, readSeedFromNdef, writeSeedToNdef, cancelNfcSession } from "../lib/nfc";

import { logger } from "@vaultkeepr/logger";
interface NfcContextState {
  isSupported: boolean;
  isScanning: boolean;
  readNfcSeed: (message?: string) => Promise<string | null>;
  writeNfcSeed: (seed: string, message?: string) => Promise<boolean>;
  cancelScan: () => Promise<void>;
}

const NfcContext = createContext<NfcContextState | undefined>(undefined);

export function NfcProvider({ children }: {children: React.ReactNode;}) {
  const [isSupported, setIsSupported] = useState(false);
  const [isScanning, setIsScanning] = useState(false);

  useEffect(() => {
    async function checkSupport() {
      if (Platform.OS === "web") {
        setIsSupported(false);
        return;
      }
      try {
        const supported = await initNfc();
        setIsSupported(supported);
      } catch (e) {
        logger.warn("[NfcProvider] NFC init failed:", e);
        setIsSupported(false);
      }
    }
    checkSupport();

    return () => {
      cancelNfcSession().catch(() => {});
    };
  }, []);

  const readNfcSeed = async (msg?: string) => {
    if (!isSupported) throw new Error("NFC Non Supporté");
    setIsScanning(true);
    try {
      const result = await readSeedFromNdef(msg);
      return result;
    } finally {
      setIsScanning(false);
    }
  };

  const writeNfcSeed = async (seed: string, msg?: string) => {
    if (!isSupported) throw new Error("NFC Non Supporté");
    setIsScanning(true);
    try {
      const result = await writeSeedToNdef(seed, msg);
      return result;
    } finally {
      setIsScanning(false);
    }
  };

  const cancelScan = async () => {
    try {
      await cancelNfcSession();
    } catch {}
    setIsScanning(false);
  };

  return (
    <NfcContext.Provider
      value={{
        isSupported,
        isScanning,
        readNfcSeed,
        writeNfcSeed,
        cancelScan
      }}>
      
      {children}
    </NfcContext.Provider>);

}

export function useNfc() {
  const context = useContext(NfcContext);
  if (context === undefined) {
    throw new Error("useNfc must be used within a NfcProvider");
  }
  return context;
}