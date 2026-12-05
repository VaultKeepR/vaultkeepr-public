import { useState, useEffect, useCallback } from "react";
import type { VaultEntry } from "../types";
import { migrateEntries } from "../lib/entries";
import { sendMessage } from "../lib/chromeMessaging";
import { getCachedPassword } from "../lib/getCachedPassword";

const VAULT_ENTRIES_KEY = "vaultEntries";
const VAULT_LOCKED_KEY = "vaultLocked";

interface SessionState {
  vaultEntries: VaultEntry[] | null;
  vaultLocked: boolean;
}





const IS_DEV = typeof chrome === "undefined" || !chrome?.storage?.session;
const IS_DEMO_URL = (() => {
  if (process.env.NODE_ENV === "production") return false;
  try {
    const v = new URLSearchParams(window.location.search).get("demo");
    return v === "1" || v === "premium";
  } catch {
    return false;
  }
})();

// Demo premium forcing lives in usePremium (post-load state force): a storage
// key alone is blanked by load()'s decision write-back, and chooseLicence
// distrusts a bare local date without a licence key.

// Build-time gate: prod bundles must not embed demo credentials (store review
// hygiene) — minifier drops the literal when NODE_ENV is folded to "production".
// The entries are fictional; their TOTP secrets are synthetic (base32 of a
// label, or public RFC 6238 test vectors).
const DEMO_ENTRIES: VaultEntry[] =
  process.env.NODE_ENV === "production" ? [] : [
{
  id: "demo-1",
  url: "https://github.com",
  username: "alex.morgan",
  password: "Kz#9vQ!mL2@xWp4e",
  folder: "identifiants",
  totpSecret: "JBSWY3DPEHPK3PXP",
  createdAt: "2026-01-15T10:30:00Z",
  useCount: 87,
  lastUsedAt: Date.now() - 1200000,
  customGroup: "Development",
  favorite: true,
  tags: ["dev", "git", "work"],
  notes: "Personal & OSS projects",
  passwordChangedAt: Date.now() - 86400000 * 12
},
{
  id: "demo-2",
  url: "https://mail.google.com",
  username: "alex.morgan@gmail.com",
  password: "Tm$8nR!wF3#bYq6j",
  folder: "identifiants",
  createdAt: "2025-09-10T14:00:00Z",
  useCount: 214,
  lastUsedAt: Date.now() - 600000,
  customGroup: "Personal",
  favorite: true,
  tags: ["email", "google"],
  passwordChangedAt: Date.now() - 86400000 * 30
},
{
  id: "demo-3",
  url: "https://netflix.com",
  username: "alex.morgan@gmail.com",
  password: "Hd@5kP!nV8#rWx2m",
  folder: "identifiants",
  createdAt: "2025-12-25T20:00:00Z",
  useCount: 34,
  lastUsedAt: Date.now() - 86400000,
  customGroup: "Personal",
  tags: ["streaming", "entertainment"]
},
{
  id: "demo-4",
  url: "https://binance.com",
  username: "alexm_trade",
  password: "Qw!7zX#mK4$nLp9v",
  folder: "identifiants",
  totpSecret: "KZFS2ZDFNVXS2MBU",
  createdAt: "2026-01-05T08:00:00Z",
  useCount: 156,
  lastUsedAt: Date.now() - 3600000,
  customGroup: "Finance",
  favorite: true,
  tags: ["crypto", "trading", "2FA"],
  notes: "Main trading account — withdrawal whitelist enabled",
  passwordChangedAt: Date.now() - 86400000 * 7
},
{
  id: "demo-5",
  url: "https://console.aws.amazon.com",
  username: "alex@startupco.io",
  password: "Bv#3wN!rT6@yJm8k",
  folder: "identifiants",
  totpSecret: "GEZDGNBVGY3TQOJQ",
  createdAt: "2025-11-28T16:45:00Z",
  useCount: 63,
  lastUsedAt: Date.now() - 7200000,
  customGroup: "Work",
  favorite: true,
  tags: ["cloud", "infra", "2FA"],
  notes: "Production AWS — IAM admin role"
},
{
  id: "demo-6",
  url: "https://dashboard.stripe.com",
  username: "alex@startupco.io",
  password: "Cp#8xV!nK3@wMr5q",
  folder: "identifiants",
  totpSecret: "KZFS2ZDFNVXS2MBW",
  createdAt: "2026-02-20T11:30:00Z",
  useCount: 41,
  lastUsedAt: Date.now() - 14400000,
  customGroup: "Finance",
  favorite: true,
  tags: ["payments", "business", "2FA"],
  notes: "Stripe live keys — handle with care"
},
{
  id: "demo-7",
  url: "",
  username: "Visa ·••• 0366",
  password: "4532015112830366",
  folder: "cartes",
  notes: JSON.stringify({ expiry: "09/28", cvv: "437", type: "visa" }),
  createdAt: "2025-06-15T00:00:00Z",
  useCount: 12,
  lastUsedAt: Date.now() - 86400000 * 2
},
{
  id: "demo-8",
  url: "",
  username: "SSH keys — prod",
  password: "",
  folder: "notes",
  notes: "ssh-rsa AAAAB3NzaC1yc2EAAAADAQAB... (demo key)\nHost: prod.vaultkeepr.xyz",
  notesMasked: true,
  createdAt: "2025-11-20T11:00:00Z"
},
{
  id: "demo-9",
  url: "",
  username: "MetaMask — Main",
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


export function useChromeSession(): {
  entries: VaultEntry[];
  locked: boolean;
  setEntries: (entries: VaultEntry[]) => Promise<void>;
  setLocked: (locked: boolean) => Promise<void>;
  loading: boolean;
  hasLocalBackup: boolean;
} {
  const [state, setState] = useState<SessionState>({
    vaultEntries: null,
    vaultLocked: true
  });
  const [loading, setLoading] = useState(true);
  const [hasLocalBackup, setHasLocalBackup] = useState(false);


  useEffect(() => {
    if (!IS_DEV && !IS_DEMO_URL) return;

    setState({ vaultEntries: DEMO_ENTRIES, vaultLocked: false });
    setHasLocalBackup(false);
    setLoading(false);
  }, []);

  const load = useCallback(async () => {
    if (IS_DEV || IS_DEMO_URL) return;
    try {
      const data = await chrome.storage.session.get([
      VAULT_ENTRIES_KEY,
      VAULT_LOCKED_KEY]
      );
      let vaultEntries = data[VAULT_ENTRIES_KEY] as
      VaultEntry[] |
      undefined |
      null;
      let vaultLocked = data[VAULT_LOCKED_KEY] === true;

      if (vaultLocked) {
        vaultEntries = null;
      } else if (!Array.isArray(vaultEntries)) {
        vaultLocked = true;
        vaultEntries = null;
      } else {
        vaultEntries = migrateEntries(vaultEntries);
      }

      setState({
        vaultEntries: vaultLocked ?
        null :
        Array.isArray(vaultEntries) ?
        vaultEntries :
        null,
        vaultLocked
      });
      if (vaultLocked) {
        sendMessage({ type: "GET_HAS_LOCAL_BACKUP" }).
        then((r) => setHasLocalBackup(r.hasBackup)).
        catch(() => setHasLocalBackup(false));
      } else {
        setHasLocalBackup(false);
      }
    } catch {
      setState({ vaultEntries: null, vaultLocked: true });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (IS_DEV || IS_DEMO_URL) return;
    load();
    const listener = (changes: {
      [key: string]: chrome.storage.StorageChange;
    }) => {
      if (VAULT_ENTRIES_KEY in changes) {
        const v = changes[VAULT_ENTRIES_KEY].newValue;
        setState((prev) => ({
          ...prev,
          vaultEntries: Array.isArray(v) ? v : null
        }));
      }
      if (VAULT_LOCKED_KEY in changes) {




        const nv = changes[VAULT_LOCKED_KEY].newValue;
        const v = nv === undefined ? true : nv === true;
        setState((prev) => ({
          ...prev,
          vaultLocked: v,
          vaultEntries: v ? null : prev.vaultEntries
        }));
        if (v) {
          sendMessage({ type: "GET_HAS_LOCAL_BACKUP" }).
          then((r) => setHasLocalBackup(r.hasBackup)).
          catch(() => setHasLocalBackup(false));
        } else {
          setHasLocalBackup(false);
        }
      }
    };
    chrome.storage.session.onChanged.addListener(listener);
    return () => chrome.storage.session.onChanged.removeListener(listener);
  }, [load]);

  const setEntries = useCallback(async (entries: VaultEntry[]) => {
    if (IS_DEV || IS_DEMO_URL) {
      setState((prev) => ({ ...prev, vaultEntries: entries }));
      return;
    }
    await chrome.storage.session.set({ [VAULT_ENTRIES_KEY]: entries });
    setState((prev) => ({ ...prev, vaultEntries: entries }));
  }, []);

  const setLocked = useCallback(async (locked: boolean) => {
    if (IS_DEV || IS_DEMO_URL) {
      setState((prev) => ({
        ...prev,
        vaultLocked: locked,
        vaultEntries: locked ? null : DEMO_ENTRIES
      }));
      return;
    }
    if (locked) {

      const prfData = await chrome.storage.local.get(
        "vaultKeeperPrfCredentials"
      );
      const hasPrf =
      Array.isArray(prfData?.vaultKeeperPrfCredentials) &&
      prfData.vaultKeeperPrfCredentials.length > 0;
      if (hasPrf) {

        const session = await chrome.storage.session.get([VAULT_ENTRIES_KEY]);
        const currentEntries = session?.[VAULT_ENTRIES_KEY];
        if (Array.isArray(currentEntries) && currentEntries.length > 0) {
          const pwd = await getCachedPassword();
          await chrome.storage.session.set({
            vaultKeeperPrfCachedEntries: currentEntries,

            ...(pwd ? { vaultKeeperPrfCachedPassword: pwd } : {})
          });
        }
      }
    }
    await chrome.storage.session.set({
      [VAULT_LOCKED_KEY]: locked,
      ...(locked ? { [VAULT_ENTRIES_KEY]: [] } : {})
    });
    setState((prev) => ({
      ...prev,
      vaultLocked: locked,
      vaultEntries: locked ? null : prev.vaultEntries
    }));
  }, []);

  return {
    entries: state.vaultEntries ?? [],
    locked: state.vaultLocked,
    setEntries,
    setLocked,
    loading,
    hasLocalBackup
  };
}