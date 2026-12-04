import React, { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Application from "expo-application";
import type { VaultEntry } from "@vaultkeepr/core";










const STORAGE_KEY = "vaultkeeper_demo_mode";

// The .demo build exists for store-listing screenshots: the fake vault is always on.
const IS_DEMO_BUILD = (Application.applicationId || "").endsWith(".demo");
const now = Date.now();



export const DEMO_EMAIL = "user@demo.xyz";
export const DEMO_USERNAME = "DemoUser";
export const DEMO_WALLET = "0x1234...abcd";
export const DEMO_NOTES = "This is a demo secure note.";
export const DEMO_PASSWORD = "D3m0P@ssw0rd!";
export const DEMO_CARD_NUMBER = "4242424242424242";
export const DEMO_CARDHOLDER = "John Doe";



const DEMO_ENTRIES: VaultEntry[] = [
{
  id: "demo-1",
  folder: "identifiants",
  username: "john.doe@proton.me",
  password: "Tr0ub4dor&3!Secure",
  url: "https://github.com",
  createdAt: new Date(now - 3600000).toISOString(),
  modifiedAt: now - 1800000,
  favorite: true
},
{
  id: "demo-2",
  folder: "identifiants",
  username: "john_doe",
  password: "C0rrect!H0rse#2024",
  url: "https://twitter.com",
  createdAt: new Date(now - 7200000).toISOString(),
  modifiedAt: now - 3600000,
  tags: ["social"]
},
{
  id: "demo-3",
  folder: "identifiants",
  username: "johndoe@gmail.com",
  password: "MyStr0ng!Pass123",
  url: "https://amazon.com",
  createdAt: new Date(now - 10800000).toISOString(),
  modifiedAt: now - 5400000,
  tags: ["shopping"]
},
{
  id: "demo-4",
  folder: "identifiants",
  username: "jdoe",
  password: "N3tflix!Secure2024",
  url: "https://netflix.com",
  createdAt: new Date(now - 14400000).toISOString(),
  modifiedAt: now - 7200000
},
{
  id: "demo-5",
  folder: "identifiants",
  username: "admin@vaultkeepr.xyz",
  password: "V@ultK33pR!2024",
  url: "https://vaultkeepr.xyz",
  totpSecret: "JBSWY3DPEHPK3PXP",
  createdAt: new Date(now - 900000).toISOString(),
  modifiedAt: now - 900000,
  favorite: true
},
{
  id: "demo-6",
  folder: "identifiants",
  username: "j.doe@outlook.com",
  password: "OutL00k!Str0ng",
  url: "https://outlook.live.com",
  createdAt: new Date(now - 18000000).toISOString(),
  modifiedAt: now - 9000000
},
{
  id: "demo-10",
  folder: "cartes",
  url: "",
  username: "",
  password: "4242424242424242",
  notes: JSON.stringify({
    expiry: "12/28",
    cvv: "123",
    cardholderName: "John Doe"
  }),
  createdAt: new Date(now - 86400000).toISOString(),
  modifiedAt: now - 86400000
},
{
  id: "demo-11",
  folder: "cartes",
  url: "",
  username: "",
  password: "5555555555554444",
  notes: JSON.stringify({
    expiry: "06/27",
    cvv: "456",
    cardholderName: "Jane Doe"
  }),
  createdAt: new Date(now - 172800000).toISOString(),
  modifiedAt: now - 172800000
},
{
  id: "demo-20",
  folder: "notes",
  url: "",
  username: "",
  password: "",
  notes: "Exemple : configuration NAS Synology\nIP : 192.168.1.x",
  notesMasked: true,
  createdAt: new Date(now - 43200000).toISOString(),
  modifiedAt: now - 43200000
},
{
  id: "demo-21",
  folder: "notes",
  url: "",
  username: "",
  password: "",
  notes: "WiFi Bureau : MonReseauSecure / MotDePasse123\nVPN : vpn.company.com / admin",
  notesMasked: true,
  createdAt: new Date(now - 50000000).toISOString(),
  modifiedAt: now - 50000000
},
{
  id: "demo-30",
  folder: "identites",
  url: "",
  username: "",
  password: "",
  notes: JSON.stringify({
    firstName: "John",
    lastName: "Doe",
    email: "john.doe@example.com",
    phone: "+33 6 12 34 56 78",
    birthDate: "1990-01-15",
    address: "42 Rue de la Paix",
    postalCode: "75002",
    city: "Paris",
    country: "France"
  }),
  createdAt: new Date(now - 200000000).toISOString(),
  modifiedAt: now - 200000000
},
{
  id: "demo-40",
  folder: "seeds",
  url: "",
  username: "",
  password: "abandon ability able about above absent absorb abstract absurd abuse access accident",
  notes: JSON.stringify({
    walletName: "My Crypto Wallet",
    appPassword: "WalletP@ss2024!"
  }),
  createdAt: new Date(now - 300000000).toISOString(),
  modifiedAt: now - 300000000
}];




export function maskEmail(email: string | undefined): string {
  if (!email) return "";
  return DEMO_EMAIL;
}

export function maskUsername(username: string | undefined): string {
  if (!username) return "";
  return DEMO_USERNAME;
}

export function maskUrl(url: string | undefined): string {
  if (!url) return "";
  return "https://demo.xyz";
}

export function maskNotes(notes: string | undefined): string {
  if (!notes) return "";
  return DEMO_NOTES;
}

export function maskTitle(title: string, folder: string): string {
  switch (folder) {
    case "cartes":return "Demo Card";
    case "notes":return "Demo Note";
    case "identites":return "Demo User";
    case "seeds":return "Crypto Seed";
    default:return "Demo Login";
  }
}



interface DemoContextValue {
  isDemoMode: boolean;
  enableDemo: () => void;
  disableDemo: () => void;
  toggleDemo: () => void;
  demoEntries: VaultEntry[];
}

const DemoContext = createContext<DemoContextValue | null>(null);

export function useDemoMode(): DemoContextValue {
  const ctx = useContext(DemoContext);
  if (!ctx) throw new Error("useDemoMode must be used within DemoProvider");
  return ctx;
}

export function DemoProvider({ children }: {children: ReactNode;}) {


  const [isDemoMode, setIsDemoMode] = useState(IS_DEMO_BUILD);

  useEffect(() => {
    if (IS_DEMO_BUILD) return; // shortcut: forced on, never persisted
    AsyncStorage.getItem(STORAGE_KEY).then((val) => {
      setIsDemoMode(val === "true");
    });
  }, []);

  const enableDemo = useCallback(async () => {
    setIsDemoMode(true);
    await AsyncStorage.setItem(STORAGE_KEY, "true");
  }, []);

  const disableDemo = useCallback(async () => {
    setIsDemoMode(false);
    await AsyncStorage.setItem(STORAGE_KEY, "false");
  }, []);

  const toggleDemo = useCallback(async () => {
    const next = !isDemoMode;
    setIsDemoMode(next);
    await AsyncStorage.setItem(STORAGE_KEY, next ? "true" : "false");
  }, [isDemoMode]);

  const value: DemoContextValue = {
    isDemoMode,
    enableDemo,
    disableDemo,
    toggleDemo,
    demoEntries: DEMO_ENTRIES
  };

  return <DemoContext.Provider value={value}>{children}</DemoContext.Provider>;
}