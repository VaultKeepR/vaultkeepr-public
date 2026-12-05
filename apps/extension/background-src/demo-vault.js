// Fictional demo vault. Every value here is synthetic: the TOTP secrets are
// base32 of a label ("VaultKeepR demo account N") or public RFC 6238 test
// vectors, and the production build swaps this module for demo-vault-stub.js.
export const DEMO_VAULT_PASSWORD = "VaultKeepR-Demo-2026!";

export const DEMO_ENTRIES = [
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
    username: "Visa •••• 0366",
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
  }
];
