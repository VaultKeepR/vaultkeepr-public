import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

import {
  getPersonalNode,
  setPersonalNode,
  setPersonalNodeIpnsName,
  parsePersonalNodeConfig,
  testPersonalNode,
} from "./personalNode";

const store = new Map<string, unknown>();

beforeEach(() => {
  store.clear();
  vi.stubGlobal("chrome", {
    storage: {
      local: {
        get: vi.fn(async (key: string) => (store.has(key) ? { [key]: store.get(key) } : {})),
        set: vi.fn(async (obj: Record<string, unknown>) => {
          for (const [k, v] of Object.entries(obj)) store.set(k, v);
        }),
        remove: vi.fn(async (key: string) => {
          store.delete(key);
        }),
      },
    },
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const CFG = { rpcUrl: "http://127.0.0.1:5001/", token: "tok", gatewayUrl: "http://127.0.0.1:8080/" };

describe("personal node settings: empty = managed cloud (default)", () => {
  it("returns null when nothing is stored", async () => {
    expect(await getPersonalNode()).toBeNull();
  });

  it("returns null when the stored config misses rpcUrl or token", async () => {
    store.set("vaultKeeperPersonalNode", { rpcUrl: "http://127.0.0.1:5001", token: "" });
    expect(await getPersonalNode()).toBeNull();
  });

  it("saves trimmed urls (no trailing slash) and reads them back", async () => {
    await setPersonalNode(CFG);
    const cfg = await getPersonalNode();
    expect(cfg).toEqual({
      rpcUrl: "http://127.0.0.1:5001",
      token: "tok",
      gatewayUrl: "http://127.0.0.1:8080",
      ipnsName: "",
    });
  });

  it("clearing removes the stored config (back to managed)", async () => {
    await setPersonalNode(CFG);
    await setPersonalNode(null);
    expect(await getPersonalNode()).toBeNull();
    expect(store.has("vaultKeeperPersonalNode")).toBe(false);
  });

  it("merges the generated IPNS name into the stored config", async () => {
    await setPersonalNode(CFG);
    await setPersonalNodeIpnsName("k2k4rtest");
    expect((await getPersonalNode())?.ipnsName).toBe("k2k4rtest");
  });
});

describe("personal node config parsing (vaultkeepr-node.json paste)", () => {
  it("parses the bundle json { rpcUrl, token, gatewayUrl }", () => {
    const cfg = parsePersonalNodeConfig(
      JSON.stringify({ rpcUrl: "http://127.0.0.1:5001", token: "tok", gatewayUrl: "http://127.0.0.1:8080" }),
    );
    expect(cfg).toEqual({ rpcUrl: "http://127.0.0.1:5001", token: "tok", gatewayUrl: "http://127.0.0.1:8080", ipnsName: undefined });
  });

  it("rejects json without a token, bare urls stay, garbage is null", () => {
    expect(parsePersonalNodeConfig(JSON.stringify({ rpcUrl: "http://x:5001" }))).toBeNull();
    expect(parsePersonalNodeConfig("http://192.168.1.50:5001")).toEqual({ rpcUrl: "http://192.168.1.50:5001", token: "" });
    expect(parsePersonalNodeConfig("hello world")).toBeNull();
    expect(parsePersonalNodeConfig("")).toBeNull();
  });
});

describe("personal node connection test (rpc id)", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("sends the bearer token and returns true on 200", async () => {
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await testPersonalNode({ rpcUrl: "http://127.0.0.1:5001", token: "tok" })).toBe(true);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("http://127.0.0.1:5001/api/v0/id");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer tok");
  });

  it("returns false on 403 (bad token) and on network failure", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("denied", { status: 403 })));
    expect(await testPersonalNode({ rpcUrl: "http://127.0.0.1:5001", token: "bad" })).toBe(false);
    vi.stubGlobal("fetch", vi.fn(async () => {
      throw new Error("ECONNREFUSED");
    }));
    expect(await testPersonalNode({ rpcUrl: "http://127.0.0.1:9999", token: "tok" })).toBe(false);
  });
});