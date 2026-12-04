



import { describe, it, expect, beforeEach, vi, afterEach } from "vitest";
import { PortBroker } from "./port-broker";







interface FakePort {
  name: string;
  posted: unknown[];
  onMessageListeners: Array<(msg: unknown) => void>;
  onDisconnectListeners: Array<() => void>;
  postMessage: (msg: unknown) => void;
  disconnect: () => void;
}

interface FakeChrome {
  ports: FakePort[];
  connect: (opts: {name: string;}) => FakePort;
  reset: () => void;
}

function installChromeFake(): FakeChrome {
  const ports: FakePort[] = [];
  const fakeChrome: FakeChrome = {
    ports,
    connect(opts) {
      const port: FakePort = {
        name: opts.name,
        posted: [],
        onMessageListeners: [],
        onDisconnectListeners: [],
        postMessage(msg) {
          port.posted.push(msg);
        },
        disconnect() {
          for (const l of port.onDisconnectListeners.slice()) {
            try {
              l();
            } catch {

            }
          }
        }
      };
      ports.push(port);



      return {
        name: port.name,
        postMessage: port.postMessage,
        disconnect: port.disconnect,
        onMessage: {
          addListener: (l: (msg: unknown) => void) => {
            port.onMessageListeners.push(l);
          }
        },
        onDisconnect: {
          addListener: (l: () => void) => {
            port.onDisconnectListeners.push(l);
          }
        }
            } as unknown as FakePort;
    },
    reset() {
      ports.length = 0;
    }
  };
  (globalThis as unknown as {chrome: {runtime: {id: string;lastError: {message: string | null;};connect: typeof fakeChrome.connect;};};}).chrome = {
    runtime: {
      id: "test-extension-id",
      lastError: { message: null },
      connect: fakeChrome.connect
    }
  };
  return fakeChrome;
}

describe("PortBroker", () => {
  let fake: FakeChrome;
  beforeEach(() => {
    fake = installChromeFake();
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    delete (globalThis as {chrome?: unknown;}).chrome;
  });

  it("connects on construction when autoConnect is true", () => {
    const broker = new PortBroker({ name: "test" });
    expect(broker.isConnected()).toBe(true);
    expect(fake.ports.length).toBe(1);
    expect(fake.ports[0].name).toBe("test");
  });

  it("does NOT connect when autoConnect is false", () => {
    const broker = new PortBroker({ name: "test", autoConnect: false });
    expect(broker.isConnected()).toBe(false);
    expect(fake.ports.length).toBe(0);
    broker.connect();
    expect(broker.isConnected()).toBe(true);
  });

  it("sends messages via postMessage", () => {
    const broker = new PortBroker({ name: "test" });
    const ok = broker.send({ type: "PING" });
    expect(ok).toBe(true);
    expect(fake.ports[0].posted).toEqual([{ type: "PING" }]);
  });

  it("reconnects after disconnect with debounced delay", () => {
    const broker = new PortBroker({ name: "test", reconnectDelayMs: 350 });
    expect(fake.ports.length).toBe(1);

    fake.ports[0].disconnect();
    expect(broker.isConnected()).toBe(false);

    expect(fake.ports.length).toBe(1);

    vi.advanceTimersByTime(350);
    expect(fake.ports.length).toBe(2);
  });

  it("invokes onMessage for messages from the SW", () => {
    const onMessage = vi.fn();
    new PortBroker({ name: "test", onMessage });
    fake.ports[0].onMessageListeners[0]({ type: "PONG" });
    expect(onMessage).toHaveBeenCalledWith({ type: "PONG" });
  });

  it("invokes onDisconnect when the port disconnects", () => {
    const onDisconnect = vi.fn();
    new PortBroker({ name: "test", onDisconnect });
    fake.ports[0].disconnect();
    expect(onDisconnect).toHaveBeenCalled();
  });

  it("send returns false after dispose", () => {
    const broker = new PortBroker({ name: "test" });
    broker.dispose();
    expect(broker.send({ type: "X" })).toBe(false);
  });

  it("dispose cancels pending reconnect", () => {
    const broker = new PortBroker({ name: "test", reconnectDelayMs: 1000 });
    fake.ports[0].disconnect();
    broker.dispose();
    vi.advanceTimersByTime(2000);

    expect(fake.ports.length).toBe(1);
  });

  it("connect is idempotent", () => {
    const broker = new PortBroker({ name: "test" });
    broker.connect();
    broker.connect();
    expect(fake.ports.length).toBe(1);
  });
});