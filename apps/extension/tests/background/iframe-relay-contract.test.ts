import { beforeEach, describe, expect, it, vi } from "vitest";
import { registerAutofillHandlers } from "../../background-src/messaging/autofill.js";
vi.mock("../../background-src/storage.js", () => ({ getVaultEntries: async () => ({ entries: [{ id: "synthetic", url: "https://example.com", username: "audit-user" }], locked: false }) }));
const sendMessage = vi.fn(async () => ({ success: true }));
let dispatch: Map<string, (...args: any[]) => any>;
beforeEach(() => {
  sendMessage.mockClear();
  vi.stubGlobal("chrome", { runtime: { lastError: null }, webNavigation: { getFrame: vi.fn(async () => ({ url: "https://accounts.example.com/frame" })) }, tabs: { sendMessage } });
  dispatch = new Map(); registerAutofillHandlers(dispatch);
});

describe("iframe focus relay", () => {
  it("preserves confidence and destination while addressing only the top frame", async () => {
    dispatch.get("IFRAME_LOGIN_FIELD_FOCUSED")!({ fieldType: "password", confidence: 15, frameUrl: "https://untrusted.invalid", fieldRect: { top: 10, left: 10, width: 200, height: 30 } }, { tab: { id: 4 }, frameId: 7 }, vi.fn());
    await vi.waitFor(() => expect(sendMessage).toHaveBeenCalledOnce());
    const [tabId, message, target] = sendMessage.mock.calls[0] as any[];
    expect(tabId).toBe(4);
    expect(message).toMatchObject({ type: "SHOW_LOGIN_OVERLAY_FROM_IFRAME", sourceFrameId: 7, frameUrl: "https://accounts.example.com/frame", confidence: 15 });
    expect(target).toEqual({ frameId: 0 });
  });
});
