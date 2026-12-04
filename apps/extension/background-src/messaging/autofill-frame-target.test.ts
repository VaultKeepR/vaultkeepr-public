import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

type Handler = (
  message: unknown,
  sender: unknown,
  sendResponse: (value: unknown) => void
) => unknown;

const handlers = new Map<string, Handler>();

const dispatch = {
  set(type: string, handler: Handler) {
    handlers.set(type, handler);
  }
};

async function loadHandler() {
  vi.resetModules();
  handlers.clear();
  const mod = await import("./autofill.js");
  mod.registerAutofillHandlers(dispatch);
  return handlers.get("FILL_CARD")!;
}

describe("FILL_CARD frame targeting", () => {
  beforeEach(() => {
    vi.stubGlobal("chrome", {
      runtime: { lastError: null },
      webNavigation: {
        getAllFrames: vi.fn((_opts: unknown, cb: (frames: unknown[]) => void) => {
          cb([
            { frameId: 0, url: "https://shop.example/checkout" },
            { frameId: 7, url: "https://js.stripe.com/v3/elements.html" },
            { frameId: 9, url: "https://analytics.example/pixel.js" }
          ]);
        })
      },
      tabs: { sendMessage: vi.fn(async () => ({})) }
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("never broadcasts the card payload to every frame", async () => {
    const handler = await loadHandler();
    handler(
      {
        type: "FILL_CARD",
        card: {
          fullNumber: "4111111111111111",
          expiry: "12/28",
          cvv: "123",
          cardholderName: "TEST HOLDER",
          brand: "visa"
        }
      },
      { tab: { id: 42 } },
      () => {}
    );

    const sendMessage = (globalThis.chrome as unknown as { tabs: { sendMessage: ReturnType<typeof vi.fn> } })
      .tabs.sendMessage;
    expect(sendMessage).toHaveBeenCalled();

    const calls = sendMessage.mock.calls as Array<[number, { type: string; card?: unknown; fieldType?: string; value?: string }, unknown?]>;

    // The full card payload only goes to the top frame.
    const fullPayloadCalls = calls.filter((c) => c[1].type === "FILL_CARD");
    expect(fullPayloadCalls.length).toBeGreaterThan(0);
    for (const call of fullPayloadCalls) {
      expect(call[2]).toEqual({ frameId: 0 });
    }

    // No message (card payload or not) is broadcast to the analytics frame.
    const analyticsCalls = calls.filter((c) => (c[2] as { frameId?: number })?.frameId === 9);
    expect(analyticsCalls).toHaveLength(0);

    // The payment frame receives the individual fields, with the mapped values.
    const frameCalls = calls.filter((c) => c[1].type === "FILL_IFRAME_FIELD");
    expect(frameCalls.length).toBeGreaterThan(0);
    for (const call of frameCalls) {
      expect(call[2]).toEqual({ frameId: 7 });
    }
    const byType: Record<string, string> = {};
    for (const call of frameCalls) {
      byType[call[1].fieldType!] = call[1].value!;
    }
    expect(byType["cc-number"]).toBe("4111111111111111");
    expect(byType["cc-name"]).toBe("TEST HOLDER");
    expect(byType["cc-exp-month"]).toBe("12");
    expect(byType["cc-exp-year"]).toBe("28");
    expect(byType["cc-csc"]).toBe("123");
  });

  it("targets the top frame only when there is no payment frame", async () => {
    (globalThis.chrome as unknown as { webNavigation: { getAllFrames: unknown } }).webNavigation.getAllFrames = (
      _opts: unknown,
      cb: (frames: unknown[]) => void
    ) => cb([{ frameId: 0, url: "https://shop.example/checkout" }]);

    const handler = await loadHandler();
    handler(
      { type: "FILL_CARD", card: { fullNumber: "4111111111111111", expiry: "12/28" } },
      { tab: { id: 42 } },
      () => {}
    );

    const sendMessage = (globalThis.chrome as unknown as { tabs: { sendMessage: ReturnType<typeof vi.fn> } })
      .tabs.sendMessage;
    const calls = sendMessage.mock.calls as Array<[number, { type: string }, unknown?]>;
    expect(calls).toHaveLength(1);
    expect(calls[0][1].type).toBe("FILL_CARD");
    expect(calls[0][2]).toEqual({ frameId: 0 });
  });
});
