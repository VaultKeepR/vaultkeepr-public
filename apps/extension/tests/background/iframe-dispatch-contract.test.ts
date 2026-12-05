import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("@vaultkeepr/ipfs", () => ({ fetchFromIpfs: vi.fn(), setIpfsGateways: vi.fn() }));
vi.mock("@vaultkeepr/sync", () => ({ toVault: vi.fn(), detectPayloadFormat: vi.fn(), importBinary: vi.fn(), migrateLegacyPayload: vi.fn() }));
vi.mock("@vaultkeepr/wallet-messages", () => ({ formatAutosaveDelegationMessage: vi.fn() }));
vi.mock("@automerge/automerge", () => ({ initAutomergeAsync: vi.fn() }));
vi.mock("../../background-src/vault-sync.js", async () => ({
  ...await vi.importActual<typeof import("../../background-src/vault-sync.js")>("../../background-src/vault-sync.js"),
  performExtensionIpfsAutosave: vi.fn().mockResolvedValue({ ok: true, skipped: true }), fetchCidFromApi: vi.fn().mockResolvedValue(null), pollCidAndSyncFromTab: vi.fn(), uploadToIpfsViaApi: vi.fn(), scheduleIpfsUpload: vi.fn(), scheduleBackupFromSession: vi.fn()
}));
import { installChromeMock, resetChromeMock } from "../helpers/chrome-mock";
import { setupMessageHandlers } from "../../background-src/messaging.js";
let chromeMock: ReturnType<typeof installChromeMock>;
let listeners: Array<(message: any, sender: any, respond: (value: any) => void) => unknown>;
beforeEach(() => {
  chromeMock = installChromeMock(); resetChromeMock(chromeMock); listeners = [];
  chromeMock.runtime.onMessage.addListener.mockImplementation(fn => listeners.push(fn));
  chromeMock.tabs.sendMessage.mockResolvedValue({ success: true });
  Object.assign(chromeMock, { webNavigation: { getFrame: vi.fn(async () => ({ url: "https://accounts.example.com/login" })) } });
  setupMessageHandlers();
});
const message = { type: "FILL_LOGIN_FRAME", sourceFrameId: 7, username: "synthetic-user", password: "NOT-A-REAL-SECRET", entryUrl: "https://example.com" };
function dispatch(sender: any, payload = message): Promise<any> { return new Promise(resolve => listeners[0](payload, sender, resolve)); }
const sender = (id: string, frameId = 0) => ({ id, frameId, url: "https://example.com/login", tab: { id: 4, url: "https://example.com/login" } });

describe("real background dispatcher → targeted frame relay", () => {
  it("allows the extension-owned top-frame picker through the security gate and waits for the child ACK", async () => {
    const reply = await dispatch(sender(chromeMock.runtime.id));
    expect(reply).toMatchObject({ success: true });
    expect(chromeMock.tabs.sendMessage).toHaveBeenCalledWith(4, expect.objectContaining({ type: "FILL_LOGIN_FRAME", entryUrl: message.entryUrl }), { frameId: 7 });
  });
  it("does not grant frame-relay privilege to another extension or a child frame", async () => {
    for (const source of [sender("untrusted-extension"), sender(chromeMock.runtime.id, 2)]) {
      const reply = await dispatch(source);
      expect(reply.success).not.toBe(true);
    }
    expect(chromeMock.tabs.sendMessage).not.toHaveBeenCalled();
  });
  it("keeps the target credential origin check after admitting the legitimate picker", async () => {
    const reply = await dispatch(sender(chromeMock.runtime.id), { ...message, entryUrl: "https://attacker.invalid" });
    expect(reply).toMatchObject({ success: false, error: "origin-mismatch" });
    expect(chromeMock.tabs.sendMessage).not.toHaveBeenCalled();
  });
});
