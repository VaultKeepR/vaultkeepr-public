import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";

// Règle validée le 2026-10-17 : une clé enregistrée est jugée par le serveur, sa date mémorisée ne compte pas ;
// une clé expirée ou refusée passe sur la licence du compte ; le palier du serveur atteint toujours l'interface.

const ADDRESS = "0x1111111111111111111111111111111111111111";
const future = () => new Date(Date.now() + 365 * 86400000).toISOString();
const past = () => new Date(Date.now() - 30 * 86400000).toISOString();

const state = vi.hoisted(() => ({
  storedKey: null as string | null,
  anyKey: null as string | null,
  localUntil: null as string | null,
  premiumUserId: null as string | null,
}));

const lib = vi.hoisted(() => ({
  setStoredLicenseKey: vi.fn(async () => undefined),
  setPremiumUntil: vi.fn(async () => undefined),
  setStoredPremiumUserId: vi.fn(async () => undefined),
}));

vi.mock("@vaultkeepr/logger", () => ({
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

vi.mock("../lib/premium", () => ({
  getStoredPremiumUntil: vi.fn(async () => state.localUntil),
  setPremiumUntil: lib.setPremiumUntil,
  getStoredPremiumUserId: vi.fn(async () => state.premiumUserId),
  setStoredPremiumUserId: lib.setStoredPremiumUserId,
  isPremiumUntilValid: (u: string | null | undefined) => !!u && new Date() < new Date(u),
  getOrCreateDeviceId: vi.fn(async () => "device-test"),
  getStoredLicenseKey: vi.fn(async () => state.storedKey),
  setStoredLicenseKey: lib.setStoredLicenseKey,
  findAnyStoredLicenseKey: vi.fn(async () => state.anyKey),
  STORAGE_KEY: "vk-test-until",
  LICENSE_KEY: "vk-test-license",
  DEVICE_ID_KEY: "vk-test-device",
}));

const premiumApi = vi.hoisted(() => ({
  getLicenseStatus: vi.fn(),
  getPremiumStatus: vi.fn(),
  activateLicense: vi.fn(async () => ({ ok: true })),
}));

vi.mock("@vaultkeepr/premium", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@vaultkeepr/premium")>();
  return { ...actual, ...premiumApi };
});

describe("usePremium : licence de l'extension", () => {
  beforeEach(() => {
    state.storedKey = null;
    state.anyKey = null;
    state.localUntil = null;
    state.premiumUserId = null;
    vi.clearAllMocks();
    premiumApi.getPremiumStatus.mockResolvedValue({ premiumUntil: null, tier: "free", isCloudPro: false });
    premiumApi.getLicenseStatus.mockResolvedValue({ ok: false, premiumUntil: null, tier: "free", isCloudPro: false, devices: [], httpStatus: 404 });
    vi.stubGlobal("chrome", {
      runtime: { sendMessage: vi.fn((_msg: unknown, cb: (r: unknown) => void) => cb({ ok: true, signature: "sig", message: "msg" })) },
      storage: { onChanged: { addListener: vi.fn(), removeListener: vi.fn() } },
    });
  });

  it("garde le palier du serveur quand une clé est enregistrée pour ce compte", async () => {
    state.storedKey = "VK-A";
    premiumApi.getLicenseStatus.mockResolvedValue({ ok: true, premiumUntil: future(), tier: "ultimate", isCloudPro: false, devices: [], httpStatus: 200 });
    const { usePremium } = await import("./usePremium");
    const { result } = renderHook(() => usePremium(ADDRESS));
    await waitFor(() => expect(result.current.licenseTier).toBe("ultimate"));
  });

  it("garde le palier et la clé quand la clé est trouvée sous une autre adresse", async () => {
    state.anyKey = "VK-B";
    premiumApi.getLicenseStatus.mockResolvedValue({ ok: true, premiumUntil: future(), tier: "ultimate", isCloudPro: false, devices: [], httpStatus: 200 });
    const { usePremium } = await import("./usePremium");
    const { result } = renderHook(() => usePremium(ADDRESS));
    await waitFor(() => expect(result.current.licenseTier).toBe("ultimate"));
    expect(lib.setStoredLicenseKey).toHaveBeenCalledWith("VK-B", ADDRESS);
  });

  it("une clé expirée passe sur la licence valide du compte", async () => {
    state.storedKey = "VK-OLD";
    premiumApi.getLicenseStatus.mockResolvedValue({ ok: true, premiumUntil: past(), tier: "premium", isCloudPro: false, devices: [], httpStatus: 200 });
    premiumApi.getPremiumStatus.mockResolvedValue({ premiumUntil: future(), tier: "ultimate", isCloudPro: false, licenseKey: "VK-NEW", devices: [] });
    const { usePremium } = await import("./usePremium");
    const { result } = renderHook(() => usePremium(ADDRESS));
    await waitFor(() => expect(result.current.licenseKey).toBe("VK-NEW"));
    expect(result.current.licenseTier).toBe("ultimate");
    expect(lib.setStoredLicenseKey).toHaveBeenCalledWith("VK-NEW", ADDRESS);
    expect(premiumApi.activateLicense).toHaveBeenCalledWith(expect.any(String), "VK-NEW", "device-test", "extension", "Chrome Extension", ADDRESS);
  });

  it("sans clé enregistrée, la licence du compte est adoptée", async () => {
    premiumApi.getPremiumStatus.mockResolvedValue({ premiumUntil: future(), tier: "ultimate", isCloudPro: false, licenseKey: "VK-NEW", devices: [] });
    const { usePremium } = await import("./usePremium");
    const { result } = renderHook(() => usePremium(ADDRESS));
    await waitFor(() => expect(result.current.licenseKey).toBe("VK-NEW"));
    expect(lib.setStoredLicenseKey).toHaveBeenCalledWith("VK-NEW", ADDRESS);
  });

  it("une date mémorisée périmée ne prolonge pas une clé expirée", async () => {
    state.storedKey = "VK-A";
    state.localUntil = future();
    const expired = past();
    premiumApi.getLicenseStatus.mockResolvedValue({ ok: true, premiumUntil: expired, tier: "ultimate", isCloudPro: false, devices: [], httpStatus: 200 });
    const { usePremium } = await import("./usePremium");
    const { result } = renderHook(() => usePremium(ADDRESS));
    await waitFor(() => expect(result.current.premiumUntil).toBe(expired));
  });
});
