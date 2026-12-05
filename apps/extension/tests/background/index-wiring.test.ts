import { describe, it, expect, vi, beforeEach } from "vitest";

// Régression : la synchro doit recevoir l'interface et le statut d'upload.
// Sans ces callbacks, le dernier CID n'est jamais écrit et « Last vault CID » reste sur « No CID yet ».

const spies = vi.hoisted(() => ({
  updateUI: vi.fn(),
  recordUploadStatus: vi.fn(),
  initializeVaultSync: vi.fn(),
}));

vi.mock("@vaultkeepr/logger", () => ({
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));
vi.mock("../../background-src/phishing.js", () => ({ setupPhishingDetection: vi.fn(async () => undefined) }));
vi.mock("../../background-src/dapp-tracking.js", () => ({ setupDappTracking: vi.fn() }));
vi.mock("../../background-src/messaging.js", () => ({ setupMessageHandlers: vi.fn() }));
vi.mock("../../background-src/navigation.js", () => ({
  setupNavigationHandlers: vi.fn(),
  updateUI: spies.updateUI,
  recordUploadStatus: spies.recordUploadStatus,
}));
vi.mock("../../background-src/vault-sync.js", () => ({ initializeVaultSync: spies.initializeVaultSync }));
vi.mock("../../background-src/storage.js", () => ({ initPersistSession: vi.fn(), initPersistSessionSync: vi.fn() }));

describe("background : câblage de la synchro", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.resetModules();
  });

  it("passe à la synchro l'interface et le statut d'upload", async () => {
    await import("../../background-src/index.js");
    expect(spies.initializeVaultSync).toHaveBeenCalledWith(
      expect.objectContaining({ updateUI: spies.updateUI, notifyUploadResult: spies.recordUploadStatus }),
    );
  });
});
