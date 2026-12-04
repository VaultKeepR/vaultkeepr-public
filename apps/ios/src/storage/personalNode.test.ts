import { describe, it, expect, vi, beforeEach } from "vitest";

// AsyncStorage is mocked: the personal-node settings live in AsyncStorage under one key.
const store = new Map<string, string>();
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: {
    getItem: async (k: string) => (store.has(k) ? store.get(k)! : null),
    setItem: async (k: string, v: string) => {
      store.set(k, v);
    },
    removeItem: async (k: string) => {
      store.delete(k);
    }
  }
}));

const { setIpfsGateways, setPersonalIpnsGateway } = vi.hoisted(() => ({
  setIpfsGateways: vi.fn(),
  setPersonalIpnsGateway: vi.fn()
}));
vi.mock("@vaultkeepr/ipfs", () => ({
  setIpfsGateways,
  setPersonalIpnsGateway,
  fetchFromStorage: vi.fn(),
  publishToNode: vi.fn(),
  unpinFromNode: vi.fn()
}));

import {
  getPersonalNode,
  setPersonalNode,
  setPersonalNodeIpnsName,
  parsePersonalNodeConfig,
  testPersonalNode,
  applyPersonalReadGateways
} from "./personalNode";

const NODE = { rpcUrl: "http://192.168.1.50:5001/", token: "nodeTok", gatewayUrl: "http://192.168.1.50:8080/" };

beforeEach(() => {
  store.clear();
  setIpfsGateways.mockClear();
  setPersonalIpnsGateway.mockClear();
});

describe("personal node settings: empty = managed cloud (default)", () => {
  it("returns null when nothing is stored, saves trimmed urls, clear removes the key", async () => {
    expect(await getPersonalNode()).toBeNull();
    await setPersonalNode(NODE);
    expect(await getPersonalNode()).toEqual({
      rpcUrl: "http://192.168.1.50:5001",
      token: "nodeTok",
      gatewayUrl: "http://192.168.1.50:8080",
      ipnsName: ""
    });
    await setPersonalNode(null);
    expect(await getPersonalNode()).toBeNull();
  });

  it("merges the generated IPNS name into the stored config", async () => {
    await setPersonalNode(NODE);
    await setPersonalNodeIpnsName("k2k4rmob");
    expect((await getPersonalNode())?.ipnsName).toBe("k2k4rmob");
  });

  it("parses vaultkeepr-node.json paste, rejects json without token", async () => {
    const c = parsePersonalNodeConfig(JSON.stringify({ rpcUrl: "http://127.0.0.1:5001", token: "t", gatewayUrl: "http://127.0.0.1:8080" }));
    expect(c?.rpcUrl).toBe("http://127.0.0.1:5001");
    expect(parsePersonalNodeConfig(JSON.stringify({ rpcUrl: "http://x" }))).toBeNull();
    expect(parsePersonalNodeConfig("garbage")).toBeNull();
  });

  it("tests the rpc id call with the bearer token", async () => {
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await testPersonalNode({ rpcUrl: "http://127.0.0.1:5001", token: "tok" })).toBe(true);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("http://127.0.0.1:5001/api/v0/id");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer tok");
    vi.unstubAllGlobals();
  });

  it("applies the personal gateway first on reads, no-op in managed mode", async () => {
    await applyPersonalReadGateways();
    expect(setIpfsGateways).not.toHaveBeenCalled();
    await setPersonalNode(NODE);
    await applyPersonalReadGateways();
    expect(setIpfsGateways).toHaveBeenCalledWith(["http://192.168.1.50:8080/ipfs", "https://ipfs.vaultkeepr.xyz/ipfs"]);
    expect(setPersonalIpnsGateway).toHaveBeenCalledWith("http://192.168.1.50:8080/ipns");
  });
});