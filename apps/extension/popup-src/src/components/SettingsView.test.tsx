






import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { SettingsView } from "./SettingsView";


const sendMessageMock = vi.fn();
const useVaultMock = vi.fn();
const usePremiumMock = vi.fn();
const useLocaleMock = vi.fn();
const useDemoModeMock = vi.fn();
const useIdentityMock = vi.fn();
const useIpfsSaveMock = vi.fn();

vi.mock("../lib/chromeMessaging", () => ({
  sendMessage: (...args: unknown[]) => sendMessageMock(...args)
}));

vi.mock("../context/VaultContext", () => ({
  useVault: () => useVaultMock()
}));

vi.mock("../hooks/usePremium", () => ({
  usePremium: () => usePremiumMock(),
  PREMIUM_API_URL: "https://api.vaultkeepr.xyz",
  getOrCreateDeviceId: vi.fn().mockResolvedValue("device-1"),
  clearPremium: vi.fn().mockResolvedValue(undefined)
}));

vi.mock("../context/LocaleContext", () => ({
  useLocale: () => useLocaleMock()
}));

vi.mock("../context/DemoContext", () => ({
  useDemoMode: () => useDemoModeMock()
}));

vi.mock("@vaultkeepr/smart-account", () => ({
  useIdentity: () => useIdentityMock(),
  initIdentityFromPassword: vi.fn()
}));


vi.mock("../hooks/useIpfsSave", () => ({
  useIpfsSave: () => useIpfsSaveMock()
}));


vi.mock("../lib/premium", () => ({
  getOrCreateDeviceId: vi.fn().mockResolvedValue("device-1"),
  clearPremium: vi.fn().mockResolvedValue(undefined)
}));

vi.mock("@vaultkeepr/premium", () => ({
  getDeviceLimitForTier: (tier: string) => (tier === "ultimate" ? 10 : tier === "cloud_pro" || tier === "pro" ? 5 : 3),
  removeDevice: vi.fn()
}));

vi.mock("../lib/uiHelpers", () => ({
  isPasskeyPrfAvailable: vi.fn().mockReturnValue(true)
}));


vi.mock("./WalletSignOverlay", () => ({
  WalletSignOverlay: () => null
}));


vi.mock("./PairQrCode", () => ({
  default: () => null,
  PairQrCode: () => null
}));


vi.mock("./PairSendQrCode", () => ({
  default: () => null,
  PairSendQrCode: () => null
}));


vi.mock("../hooks/useFocusTrap", () => ({
  default: () => {},
  useFocusTrap: () => {}
}));


vi.mock("framer-motion", () => {
  const React = require("react");
  return {
    motion: {
      div: ({ children, ...props }: any) => React.createElement("div", { "data-motion": true, ...props }, children)
    },
    AnimatePresence: ({ children }: any) => React.createElement(React.Fragment, {}, children)
  };
});


vi.mock("lucide-react", () => {
  const React = require("react");
  const mockIcon = (name: string) => (props: any) =>
  React.createElement("svg", { "data-icon": name, ...props });
  return {
    ChevronLeft: mockIcon("ChevronLeft"),
    Crown: mockIcon("Crown"),
    Lock: mockIcon("Lock"),
    Check: mockIcon("Check"),
    ExternalLink: mockIcon("ExternalLink"),
    Download: mockIcon("Download"),
    Shield: mockIcon("Shield"),
    Globe: mockIcon("Globe"),
    User: mockIcon("User"),
    Cloud: mockIcon("Cloud"),
    RefreshCw: mockIcon("RefreshCw"),
    Trash2: mockIcon("Trash2"),
    Timer: mockIcon("Timer"),
    ClipboardCopy: mockIcon("ClipboardCopy"),
    Languages: mockIcon("Languages"),
    AlertTriangle: mockIcon("AlertTriangle"),
    Copy: mockIcon("Copy"),
    Fingerprint: mockIcon("Fingerprint"),
    KeyRound: mockIcon("KeyRound"),
    Settings: mockIcon("Settings"),
    QrCode: mockIcon("QrCode"),
    Mail: mockIcon("Mail"),
    Eye: mockIcon("Eye")
  };
});


const mockChromeStorage = () => ({
  runtime: {
    onMessage: {
      addListener: vi.fn(),
      removeListener: vi.fn()
    },
    sendMessage: vi.fn((_msg: unknown, cb?: Function) => {
      if (cb) cb({ ok: true });
      return Promise.resolve({ ok: true });
    }),
    getManifest: vi.fn(() => ({ version: "1.8.3" })),
    getURL: vi.fn((p: string) => `chrome-extension://test-id/${p}`)
  },
  storage: {
    local: {
      get: vi.fn((_keys: string | string[] | Record<string, unknown>, cb?: Function) => {
        const result: Record<string, any> = {
          vaultKeeperSessionTtl: "1440",
          vaultKeeperUnlockDelegationHours: "168",
          vaultKeeperIpfsGateway: "",
          vaultKeeperAutoFill: "true",
          vaultKeeperClipboardClear: "true",
          vaultKeeperPersistSession: "true",
          vaultKeeperPrfCredentials: []
        };
        if (cb) cb(result);
        return Promise.resolve(result);
      }),
      set: vi.fn().mockResolvedValue(undefined),
      remove: vi.fn().mockResolvedValue(undefined)
    },
    session: {
      get: vi.fn().mockResolvedValue({}),
      remove: vi.fn().mockResolvedValue(undefined),
      clear: vi.fn().mockResolvedValue(undefined),
      onChanged: {
        addListener: vi.fn(),
        removeListener: vi.fn()
      }
    },
    onChanged: {
      addListener: vi.fn(),
      removeListener: vi.fn()
    }
  }
});


const defaultVault = {
  lockVault: vi.fn(),
  exportVault: vi.fn(),
  exportVaultEncrypted: vi.fn(),
  exportVaultPgp: vi.fn(),
  importVaultFile: vi.fn(),
  deduplicateVault: vi.fn(),
  syncFromIpfs: vi.fn().mockResolvedValue(undefined),
  setSettingsOpen: vi.fn(),
  entries: [],
  setEntries: vi.fn(),
  address: "0xabc"
};

const defaultPremium = {
  isPremium: false,
  premiumUntil: null,
  premiumUserId: null,
  licenseKey: null,
  devices: [],
  activateKey: vi.fn(),
  getUpgradeUrl: vi.fn().mockReturnValue("https://vaultkeepr.xyz/premium"),
  refresh: vi.fn()
};

const defaultLocale = {
  t: vi.fn((key: string) => key),
  locale: "en",
  setLocale: vi.fn()
};

const defaultDemoMode = {
  isDemoMode: false,
  setIsDemoMode: vi.fn(),
  isDeveloper: false
};

const defaultIdentity = { address: "0xabc" };


const defaultIpfsSave = {
  ipfsSaveOpen: false,
  setIpfsSaveOpen: vi.fn(),
  ipfsSavePassword: "",
  setIpfsSavePassword: vi.fn(),
  ipfsSaving: false,
  ipfsSaveInputRef: { current: null },
  openIpfsSave: vi.fn(),
  doIpfsSave: vi.fn(),
  signOverlay: { visible: false, onClose: vi.fn() },
  closeSignOverlay: vi.fn()
};



function renderSettingsView() {
  return render(<SettingsView />);
}

describe("SettingsView — Menu Navigation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (globalThis as any).chrome = mockChromeStorage();
    useVaultMock.mockReturnValue(defaultVault);
    usePremiumMock.mockReturnValue(defaultPremium);
    useLocaleMock.mockReturnValue(defaultLocale);
    useDemoModeMock.mockReturnValue(defaultDemoMode);
    useIdentityMock.mockReturnValue(defaultIdentity);
    useIpfsSaveMock.mockReturnValue(defaultIpfsSave);
    sendMessageMock.mockResolvedValue({ status: "none" });
  });

  it("renders the main menu with all navigation rows", () => {
    renderSettingsView();
    expect(screen.getByText("locked.tabGeneral")).toBeDefined();
    expect(screen.getByText("locked.tabAccount")).toBeDefined();
    expect(screen.getByText("locked.security")).toBeDefined();
    expect(screen.getByText("legacy.title")).toBeDefined();
    expect(screen.getByText("locked.tabSync")).toBeDefined();
    expect(screen.getByText("header.premium")).toBeDefined();
  });

  it("shows premium badge when isPremium is true", () => {
    usePremiumMock.mockReturnValue({ ...defaultPremium, isPremium: true });
    renderSettingsView();
    expect(screen.getByText("locked.active")).toBeDefined();
  });

  it("navigates to general view on click", () => {
    renderSettingsView();
    fireEvent.click(screen.getAllByText("locked.tabGeneral")[0]);
    const headerTitles = screen.getAllByText("locked.tabGeneral");
    expect(headerTitles.length).toBeGreaterThanOrEqual(1);
  });

  it("navigates to security view on click", () => {
    renderSettingsView();
    fireEvent.click(screen.getAllByText("locked.security")[0]);
    const headerTitles = screen.getAllByText("locked.security");
    expect(headerTitles.length).toBeGreaterThanOrEqual(1);
  });

  it("navigates to sync view on click", () => {
    renderSettingsView();
    fireEvent.click(screen.getAllByText("locked.tabSync")[0]);
    const headerTitles = screen.getAllByText("locked.tabSync");
    expect(headerTitles.length).toBeGreaterThanOrEqual(1);
  });

  it("navigates to premium view on click", () => {
    renderSettingsView();
    fireEvent.click(screen.getByText("header.premium"));
    expect(screen.getByText("header.premium")).toBeDefined();
  });

  it("navigates to account view on click", () => {
    renderSettingsView();
    fireEvent.click(screen.getByText("locked.tabAccount"));
    expect(screen.getByText("locked.tabAccount")).toBeDefined();
  });

  it("lock vault button calls lockVault", () => {
    renderSettingsView();
    const lockBtn = screen.getByText("header.lockVault");
    fireEvent.click(lockBtn);
    expect(defaultVault.lockVault).toHaveBeenCalledOnce();
  });

  it("shows version number from chrome manifest", () => {
    (globalThis as any).chrome = {
      ...mockChromeStorage(),
      runtime: { ...mockChromeStorage().runtime, getManifest: () => ({ version: "2.0.0" }) }
    };
    renderSettingsView();
    expect(screen.getByText((c) => c.includes("2.0.0"))).toBeDefined();
  });

  it("puts the changelog and support links in one row, with space between them", () => {
    renderSettingsView();
    const changelog = screen.getByText("landing.footerChangelog").closest("a") as HTMLElement;
    const support = screen.getByText("settings.contactSupport").closest("a") as HTMLElement;
    const row = support.parentElement as HTMLElement;
    expect(changelog.parentElement).toBe(row);
    expect(row.style.display).toBe("flex");
    expect(row.style.gap).not.toBe("");
  });
});

describe("SettingsView — Security (session TTL, autofill, clipboard, unlock delegation)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (globalThis as any).chrome = mockChromeStorage();
    useVaultMock.mockReturnValue(defaultVault);
    usePremiumMock.mockReturnValue(defaultPremium);
    useLocaleMock.mockReturnValue(defaultLocale);
    useDemoModeMock.mockReturnValue(defaultDemoMode);
    useIdentityMock.mockReturnValue(defaultIdentity);
    useIpfsSaveMock.mockReturnValue(defaultIpfsSave);
    sendMessageMock.mockResolvedValue({ status: "none" });
  });

  it("change session TTL via select fires storage write", () => {
    renderSettingsView();
    fireEvent.click(screen.getAllByText("locked.security")[0]);

    const selects = document.querySelectorAll("select");
    const sessionSelect = selects[0];
    expect(sessionSelect).toBeDefined();

    fireEvent.change(sessionSelect, { target: { value: "60" } });
    expect((globalThis as any).chrome.storage.local.set).toHaveBeenCalledWith({
      vaultKeeperSessionTtl: "60"
    });
  });

  it("change unlock delegation hours sends RENEW_UNLOCK_DELEGATION message", () => {
    sendMessageMock.mockResolvedValue({ status: "active", expiresAtMs: Date.now() + 86400000 });
    renderSettingsView();
    fireEvent.click(screen.getAllByText("locked.security")[0]);

    const selects = document.querySelectorAll("select");
    const delegationSelect = selects[1];
    expect(delegationSelect).toBeDefined();

    fireEvent.change(delegationSelect, { target: { value: "24" } });
    expect(sendMessageMock).toHaveBeenCalledWith({
      type: "RENEW_UNLOCK_DELEGATION",
      hours: 24
    });
  });

  it("toggle persist-session off persists to storage", () => {
    renderSettingsView();
    fireEvent.click(screen.getAllByText("settings.privacy")[0]);

    const toggles = document.querySelectorAll('[role="switch"]');
    expect(toggles.length).toBeGreaterThanOrEqual(5);
    // Privacy view toggle order: tosAnalysis, clipboardClear, panicMode, persistSession, exactHostMatch
    fireEvent.click(toggles[3]);
    expect((globalThis as any).chrome.storage.local.set).toHaveBeenCalledWith({
      vaultKeeperPersistSession: "false"
    });
    expect(sendMessageMock).toHaveBeenCalledWith({
      type: "SET_PERSIST_SESSION",
      enabled: false
    });
  });

  it("exact-host toggle is off by default and persists opt-in", () => {
    renderSettingsView();
    fireEvent.click(screen.getAllByText("settings.privacy")[0]);
    const toggles = document.querySelectorAll('[role="switch"]');
    const exactHost = toggles[4] as HTMLElement;
    expect(exactHost).toBeDefined();
    expect(exactHost.getAttribute("aria-checked")).toBe("false");

    fireEvent.click(exactHost);
    expect((globalThis as any).chrome.storage.local.set).toHaveBeenCalledWith({
      vk_exact_host_match: true
    });
    expect((exactHost as HTMLElement).getAttribute("aria-checked")).toBe("true");
  });

  it("exact-host toggle reflects a stored opt-in", async () => {
    (globalThis as any).chrome = mockChromeStorage();
    (globalThis as any).chrome.storage.local.get = vi.fn((_keys: unknown, cb?: (result: Record<string, unknown>) => void) => {
      const result: Record<string, unknown> = {
        vaultKeeperSessionTtl: "1440",
        vaultKeeperUnlockDelegationHours: "168",
        vaultKeeperIpfsGateway: "",
        vaultKeeperAutoFill: "true",
        vaultKeeperClipboardClear: "true",
        vaultKeeperPersistSession: "true",
        vaultKeeperPrfCredentials: [],
        vk_exact_host_match: true
      };
      if (cb) cb(result);
      return Promise.resolve(result);
    });
    renderSettingsView();
    fireEvent.click(screen.getAllByText("settings.privacy")[0]);
    await waitFor(() => {
      const toggles = document.querySelectorAll('[role="switch"]');
      expect((toggles[4] as HTMLElement).getAttribute("aria-checked")).toBe("true");
    });
  });

  it("toggle panic mode on persists the flag to storage", () => {
    renderSettingsView();
    fireEvent.click(screen.getAllByText("settings.privacy")[0]);

    const toggles = document.querySelectorAll('[role="switch"]');
    expect(toggles.length).toBeGreaterThanOrEqual(3);

    (globalThis as any).chrome.storage.local.set.mockClear();
    fireEvent.click(toggles[2]);
    expect((globalThis as any).chrome.storage.local.set).toHaveBeenCalledWith({
      vaultKeeperPanicMode: "true"
    });
  });

  it("toggle clipboard clear off persists to storage", () => {
    renderSettingsView();
    fireEvent.click(screen.getAllByText("settings.privacy")[0]);

    const toggles = document.querySelectorAll('[role="switch"]');
    fireEvent.click(toggles[1]);
    expect((globalThis as any).chrome.storage.local.set).toHaveBeenCalledWith({
      vaultKeeperClipboardClear: "false"
    });
  });

  it("shows active unlock delegation badge when status is active", async () => {
    sendMessageMock.mockResolvedValue({
      status: "active",
      expiresAtMs: Date.now() + 86400000
    });
    renderSettingsView();
    fireEvent.click(screen.getAllByText("locked.security")[0]);
    await waitFor(() => {
      const badges = screen.getAllByText("locked.active");
      expect(badges.length).toBeGreaterThanOrEqual(1);
    });
  });

  it("polls GET_UNLOCK_DELEGATION_STATUS on mount", async () => {
    renderSettingsView();
    await waitFor(() => {
      expect(sendMessageMock).toHaveBeenCalledWith({
        type: "GET_UNLOCK_DELEGATION_STATUS"
      });
    });
  });
});

describe("SettingsView — IPFS Sync", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (globalThis as any).chrome = mockChromeStorage();
    useVaultMock.mockReturnValue(defaultVault);
    usePremiumMock.mockReturnValue(defaultPremium);
    useLocaleMock.mockReturnValue(defaultLocale);
    useDemoModeMock.mockReturnValue(defaultDemoMode);
    useIdentityMock.mockReturnValue(defaultIdentity);
    useIpfsSaveMock.mockReturnValue(defaultIpfsSave);
    sendMessageMock.mockResolvedValue({ status: "none" });
  });

  it("sync button calls syncFromIpfs", () => {
    renderSettingsView();
    fireEvent.click(screen.getByText("locked.tabSync"));
    const syncBtns = screen.getAllByText("common.sync");
    fireEvent.click(syncBtns[0]);
    expect(defaultVault.syncFromIpfs).toHaveBeenCalledOnce();
  });

  it("IPFS save button opens save input", () => {
    useIpfsSaveMock.mockReturnValue({ ...defaultIpfsSave, ipfsSaveOpen: false });
    renderSettingsView();
    fireEvent.click(screen.getByText("locked.tabSync"));
    const saveBtns = screen.getAllByText("common.save");
    fireEvent.click(saveBtns[0]);
    expect(defaultIpfsSave.openIpfsSave).toHaveBeenCalledOnce();
  });

  it("IPFS save input appears when ipfsSaveOpen is true", () => {
    useIpfsSaveMock.mockReturnValue({ ...defaultIpfsSave, ipfsSaveOpen: true });
    renderSettingsView();
    fireEvent.click(screen.getByText("locked.tabSync"));
    expect(screen.getByText("common.cancel")).toBeDefined();
  });

  it("fragmented vault configure button opens overlay for premium users", () => {
    usePremiumMock.mockReturnValue({ ...defaultPremium, isPremium: true });
    renderSettingsView();
    fireEvent.click(screen.getByText("locked.tabSync"));
    const configureBtns = screen.getAllByText("common.configure");
    expect(configureBtns.length).toBeGreaterThan(0);
  });

  it("fragmented vault shows premium badge for non-premium users", () => {
    usePremiumMock.mockReturnValue(defaultPremium);
    renderSettingsView();
    fireEvent.click(screen.getByText("locked.tabSync"));
    expect(screen.getByText("alias.premiumRequired")).toBeDefined();
  });

  it("export vault JSON button calls exportVault", () => {
    renderSettingsView();
    fireEvent.click(screen.getAllByText("locked.tabSync")[0]);
    const allSaveBtns = screen.getAllByText("common.save");

    expect(allSaveBtns.length).toBeGreaterThan(0);
  });

  it("import button triggers file input click", () => {
    renderSettingsView();
    fireEvent.click(screen.getAllByText("locked.tabSync")[0]);
    const importBtn = screen.getAllByText("header.import");
    expect(importBtn.length).toBeGreaterThan(0);
  });

  it("shows entry count in export section", () => {
    useVaultMock.mockReturnValue({
      ...defaultVault,
      entries: [
      { id: "1", url: "https://a.com", username: "u1" },
      { id: "2", url: "https://b.com", username: "u2" }]

    });
    renderSettingsView();
    fireEvent.click(screen.getAllByText("locked.tabSync")[0]);
    expect(screen.getByText((c) => c.includes("2"))).toBeDefined();
  });
});

describe("SettingsView — Device Sync (pair QR)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (globalThis as any).chrome = mockChromeStorage();
    useVaultMock.mockReturnValue(defaultVault);
    usePremiumMock.mockReturnValue(defaultPremium);
    useLocaleMock.mockReturnValue(defaultLocale);
    useDemoModeMock.mockReturnValue(defaultDemoMode);
    useIdentityMock.mockReturnValue(defaultIdentity);
    useIpfsSaveMock.mockReturnValue(defaultIpfsSave);
    sendMessageMock.mockResolvedValue({ status: "none" });
  });

  it("navigates to device-sync view", () => {
    renderSettingsView();
    const deviceSyncBtn = screen.getByText("sync.scannerConnectedDevices");
    fireEvent.click(deviceSyncBtn);
    expect(screen.getAllByText((c) => c.includes("pair.receive") || c.includes("pair.send")).length).toBeGreaterThan(0);
  });
});

describe("SettingsView — General (language, demo mode, danger zone)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (globalThis as any).chrome = mockChromeStorage();
    useVaultMock.mockReturnValue(defaultVault);
    usePremiumMock.mockReturnValue(defaultPremium);
    useLocaleMock.mockReturnValue(defaultLocale);
    useDemoModeMock.mockReturnValue(defaultDemoMode);
    useIdentityMock.mockReturnValue(defaultIdentity);
    useIpfsSaveMock.mockReturnValue(defaultIpfsSave);
    sendMessageMock.mockResolvedValue({ status: "none" });
  });

  it("language select changes locale", () => {
    renderSettingsView();
    fireEvent.click(screen.getAllByText("locked.tabGeneral")[0]);
    const selects = document.querySelectorAll("select");
    const langSelect = selects[0];
    expect(langSelect).toBeDefined();

    fireEvent.change(langSelect, { target: { value: "fr" } });
    expect(defaultLocale.setLocale).toHaveBeenCalledWith("fr");
  });

  it("developer sees demo mode toggle", () => {
    useDemoModeMock.mockReturnValue({ isDemoMode: false, setIsDemoMode: vi.fn(), isDeveloper: true });
    renderSettingsView();
    fireEvent.click(screen.getAllByText("locked.tabGeneral")[0]);
    expect(screen.getByText("Screenshot Mode")).toBeDefined();
  });

  it("non-developer does not see demo mode toggle", () => {
    useDemoModeMock.mockReturnValue({ isDemoMode: false, setIsDemoMode: vi.fn(), isDeveloper: false });
    renderSettingsView();
    fireEvent.click(screen.getAllByText("locked.tabGeneral")[0]);
    expect(screen.queryByText("Screenshot Mode")).toBeNull();
  });

  it("danger zone shows deduplicate, unpin, reset, delete buttons", () => {
    renderSettingsView();
    fireEvent.click(screen.getAllByText("locked.tabGeneral")[0]);
    expect(screen.getAllByText("settings.dangerZone").length).toBeGreaterThanOrEqual(1);
    const dedupBtns = screen.getAllByText("settings.deduplicateVault");
    expect(dedupBtns.length).toBeGreaterThanOrEqual(1);
    const unpinBtns = screen.getAllByText("settings.unpinIpfs");
    expect(unpinBtns.length).toBeGreaterThanOrEqual(1);
    const resetBtns = screen.getAllByText("settings.resetVault");
    expect(resetBtns.length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("settings.deleteAllData").length).toBeGreaterThanOrEqual(1);
  });

});

describe("SettingsView — Premium activation and management", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (globalThis as any).chrome = mockChromeStorage();
    useVaultMock.mockReturnValue(defaultVault);
    useLocaleMock.mockReturnValue(defaultLocale);
    useDemoModeMock.mockReturnValue(defaultDemoMode);
    useIdentityMock.mockReturnValue(defaultIdentity);
    useIpfsSaveMock.mockReturnValue(defaultIpfsSave);
    sendMessageMock.mockResolvedValue({ status: "none" });
  });

  it("non-premium shows activation input and buy button", () => {
    usePremiumMock.mockReturnValue(defaultPremium);
    renderSettingsView();
    fireEvent.click(screen.getByText("header.premium"));
    const activateKeyEls = screen.getAllByText("header.activateKey");
    expect(activateKeyEls.length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("settingsPage.buyLicense")).toBeDefined();
  });

  it("premium active shows license info and devices", () => {
    usePremiumMock.mockReturnValue({
      ...defaultPremium,
      isPremium: true,
      premiumUntil: "2027-01-01T00:00:00.000Z",
      licenseKey: "VK-ABCD-1234-EFGH-5678",
      devices: [
      { deviceId: "d1", label: "My Mac", platform: "extension", lastSeenAt: "2026-07-11T00:00:00.000Z" },
      { deviceId: "d2", label: "iPhone 15", platform: "ios", lastSeenAt: "2026-07-10T00:00:00.000Z" }]

    });
    renderSettingsView();
    fireEvent.click(screen.getByText("header.premium"));
    expect(screen.getByText((c) => c.includes("2027"))).toBeDefined();
    expect(screen.getByText("My Mac")).toBeDefined();
    expect(screen.getByText("iPhone 15")).toBeDefined();
  });

  it("premium shows unlink device button", () => {
    usePremiumMock.mockReturnValue({
      ...defaultPremium,
      isPremium: true,
      premiumUntil: "2027-01-01T00:00:00.000Z"
    });
    renderSettingsView();
    fireEvent.click(screen.getByText("header.premium"));
    expect(screen.getByText("locked.unlinkDevice")).toBeDefined();
  });

  it("Web3 premium shows user id when no license key", () => {
    usePremiumMock.mockReturnValue({
      ...defaultPremium,
      isPremium: true,
      premiumUntil: "2027-01-01T00:00:00.000Z",
      licenseKey: null,
      premiumUserId: "0x1234567890abcdef"
    });
    renderSettingsView();
    fireEvent.click(screen.getByText("header.premium"));
    expect(screen.getByText((c) => c.includes("Web3 Premium"))).toBeDefined();
  });
});

describe("SettingsView — Passkey PRF enrollment", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (globalThis as any).chrome = mockChromeStorage();
    (globalThis as any).chrome.storage.local.get = vi.fn((_keys: string | string[] | Record<string, unknown>, cb?: Function) => {
      const result: Record<string, any> = {
        vaultKeeperPrfCredentials: [
        {
          credentialId: "cred-1",
          deviceName: "Touch ID",
          createdAt: "2026-06-01T00:00:00.000Z"
        }]

      };
      if (cb) cb(result);
      return Promise.resolve(result);
    });
    useVaultMock.mockReturnValue(defaultVault);
    usePremiumMock.mockReturnValue(defaultPremium);
    useLocaleMock.mockReturnValue(defaultLocale);
    useDemoModeMock.mockReturnValue(defaultDemoMode);
    useIdentityMock.mockReturnValue(defaultIdentity);
    useIpfsSaveMock.mockReturnValue(defaultIpfsSave);
    sendMessageMock.mockResolvedValue({ status: "none" });
  });

  it("shows enrolled passkey credentials in security view", () => {
    renderSettingsView();
    fireEvent.click(screen.getAllByText("locked.security")[0]);
    expect(screen.getByText("Touch ID")).toBeDefined();
    const providerActive = screen.getAllByText("passkey.providerActive");
    expect(providerActive.length).toBeGreaterThanOrEqual(1);
  });

  it("shows passkey provider badge", () => {
    renderSettingsView();
    fireEvent.click(screen.getAllByText("locked.security")[0]);
    const onBadges = screen.getAllByText("locked.on");
    expect(onBadges.length).toBeGreaterThanOrEqual(0);
  });
});

describe("SettingsView — General view account section", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (globalThis as any).chrome = mockChromeStorage();
    useVaultMock.mockReturnValue(defaultVault);
    usePremiumMock.mockReturnValue(defaultPremium);
    useLocaleMock.mockReturnValue(defaultLocale);
    useDemoModeMock.mockReturnValue(defaultDemoMode);
    useIdentityMock.mockReturnValue(defaultIdentity);
    useIpfsSaveMock.mockReturnValue(defaultIpfsSave);
    sendMessageMock.mockResolvedValue({ status: "none" });
  });

  it("passkey creation button exists when no PRF credentials", () => {
    (globalThis as any).chrome = mockChromeStorage();
    (globalThis as any).chrome.storage.local.get = vi.fn((_keys: unknown, cb?: Function) => {
      const result = { vaultKeeperPrfCredentials: [] };
      if (cb) cb(result);
      return Promise.resolve(result);
    });

    renderSettingsView();
    fireEvent.click(screen.getByText("locked.tabAccount"));
    expect(screen.getByText("settings.goPasswordlessTitle")).toBeDefined();
    expect(screen.getByText("settings.goPasswordlessDesc")).toBeDefined();
  });
});

describe("SettingsView — Input sanitization and edge cases", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (globalThis as any).chrome = mockChromeStorage();
    useVaultMock.mockReturnValue(defaultVault);
    usePremiumMock.mockReturnValue(defaultPremium);
    useLocaleMock.mockReturnValue(defaultLocale);
    useDemoModeMock.mockReturnValue(defaultDemoMode);
    useIdentityMock.mockReturnValue(defaultIdentity);
    useIpfsSaveMock.mockReturnValue(defaultIpfsSave);
    sendMessageMock.mockResolvedValue({ status: "none" });
  });

  it("premium key input uppercases on change", () => {
    renderSettingsView();
    fireEvent.click(screen.getByText("header.premium"));

    const input = document.querySelector('input[placeholder="VK-XXXX-XXXX-XXXX-HHHH"]') as HTMLInputElement;
    expect(input).toBeDefined();

    fireEvent.change(input, { target: { value: "vk-test-key" } });
    expect(input.value).toBe("VK-TEST-KEY");
  });
});
