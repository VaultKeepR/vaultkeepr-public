import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
  type ReactNode } from
"react";
import type { VaultEntry } from "../types";











const DEMO_STORAGE_KEY = "vaultkeeper_demo_mode";

const IS_DEMO_URL = (() => {
  if (process.env.NODE_ENV === "production") return false;
  try {return new URLSearchParams(window.location.search).get("demo") === "1";} catch {return false;}
})();

function isActivatedByStorage(): boolean {
  if (process.env.NODE_ENV === "production") return false;
  try {
    return localStorage.getItem(DEMO_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}


// Build-time gate: prod bundles must not embed demo credentials (store review
// hygiene) — minifier drops the literal when NODE_ENV is folded to "production".
export const DEMO_ENTRIES: VaultEntry[] =
  process.env.NODE_ENV === "production" ? [] : [
{
  id: "demo-001",
  url: "https://github.com",
  username: "alex.morgan@proton.me",
  password: "Tr0ub4dor&3Xk9!",
  folder: "identifiants",
  favorite: true,
  tags: ["dev", "work"],
  useCount: 42,
  lastUsedAt: Date.now() - 3_600_000,
  createdAt: "2025-09-12T10:00:00Z"
},
{
  id: "demo-002",
  url: "https://linear.app",
  username: "alex.morgan@proton.me",
  password: "L1n3ar$ecure#99",
  folder: "identifiants",
  tags: ["work"],
  useCount: 18,
  lastUsedAt: Date.now() - 7_200_000,
  createdAt: "2025-10-01T08:30:00Z"
},
{
  id: "demo-003",
  url: "https://figma.com",
  username: "alex.design@hey.com",
  password: "F1gma!D3s1gn2025",
  folder: "identifiants",
  tags: ["design", "work"],
  useCount: 31,
  lastUsedAt: Date.now() - 86_400_000,
  createdAt: "2025-08-20T14:00:00Z"
},
{
  id: "demo-004",
  url: "https://notion.so",
  username: "alex.morgan@proton.me",
  password: "N0ti0n#Vault2025!",
  folder: "identifiants",
  useCount: 9,
  createdAt: "2025-11-05T09:15:00Z"
},
{
  id: "demo-005",
  url: "https://1password.com",
  username: "alex.morgan@proton.me",
  password: "Migrat3d#ToVaultK",
  folder: "identifiants",
  tags: ["imported"],
  createdAt: "2025-07-01T00:00:00Z"
},

{
  id: "demo-006",
  url: "",
  username: "Alex Morgan",
  password: "4532015112830366",
  folder: "cartes",
  notes: JSON.stringify({ expiry: "09/28", cvv: "437", type: "visa" }),
  createdAt: "2025-06-15T00:00:00Z"
},
{
  id: "demo-007",
  url: "",
  username: "Alex Morgan",
  password: "5425233430109903",
  folder: "cartes",
  notes: JSON.stringify({ expiry: "12/27", cvv: "902", type: "mastercard" }),
  createdAt: "2025-10-10T00:00:00Z"
},

{
  id: "demo-008",
  url: "",
  username: "Server SSH keys",
  password: "",
  folder: "notes",
  notes: "ssh-rsa AAAAB3NzaC1yc2EAAAADAQAB... (demo key)\nHost: prod.vaultkeepr.xyz",
  notesMasked: true,
  createdAt: "2025-11-20T11:00:00Z"
},
{
  id: "demo-009",
  url: "",
  username: "Recovery codes — GitHub",
  password: "",
  folder: "notes",
  notes: "a1b2-c3d4\ne5f6-g7h8\ni9j0-k1l2",
  notesMasked: true,
  createdAt: "2025-09-05T15:30:00Z"
},

{
  id: "demo-010",
  url: "",
  username: "MetaMask",
  password: "",
  folder: "seeds",
  notes: JSON.stringify({
    walletName: "MetaMask — Main",
    seedPhrase: "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about",
    derivationPath: "m/44'/60'/0'/0",
    address: "0x71C7656EC7ab88b098defB751B7401B5f6d8976F"
  }),
  createdAt: "2025-08-01T00:00:00Z"
}];



interface DemoContextValue {
  isDemoMode: boolean;
  setIsDemoMode: (val: boolean) => void;
  isDeveloper: boolean;
  demoEntries: VaultEntry[];
}

const DemoContext = createContext<DemoContextValue | null>(null);


export function DemoProvider({ children }: {children: ReactNode;}) {
  const [isDemoMode, setIsDemoModeState] = useState<boolean>(
    () => IS_DEMO_URL || isActivatedByStorage()
  );


  const setIsDemoMode = useCallback((val: boolean) => {
    setIsDemoModeState(val);
    try {
      if (val) {
        localStorage.setItem(DEMO_STORAGE_KEY, "1");
      } else {
        localStorage.removeItem(DEMO_STORAGE_KEY);
      }
    } catch {

    }
  }, []);

  const isDeveloper = false;


  useEffect(() => {
    if (!isDeveloper) return;
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key === "D") {
        e.preventDefault();
        setIsDemoMode(!isDemoMode);
      }
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [isDemoMode, setIsDemoMode, isDeveloper]);

  const demoEntries = useMemo(() => isDemoMode ? DEMO_ENTRIES : [], [isDemoMode]);

  return (
    <DemoContext.Provider value={{ isDemoMode, setIsDemoMode, isDeveloper, demoEntries }}>
      {children}
    </DemoContext.Provider>);

}

export function useDemoMode() {
  const ctx = useContext(DemoContext);
  if (!ctx) throw new Error("useDemoMode must be used within DemoProvider");
  return ctx;
}