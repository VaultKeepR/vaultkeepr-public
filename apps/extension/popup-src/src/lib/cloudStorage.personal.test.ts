import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// Personal mode: the fragment goes to the user's node, and NO managed proof is ever requested.
// A silent fallback to the managed cloud would defeat the whole point of self-hosting.
const sendMessage = vi.hoisted(() => vi.fn());
vi.mock("./chromeMessaging", () => ({ sendMessage }));

const publishToNode = vi.hoisted(() => vi.fn());
const unpinFromNode = vi.hoisted(() => vi.fn());
vi.mock("@vaultkeepr/ipfs", () => ({
  fetchFromStorage: vi.fn(),
  setIpfsGateways: vi.fn(),
  setPersonalIpnsGateway: vi.fn(),
  publishToNode,
  unpinFromNode,
}));

import { uploadCloudFragments, deleteCloudFragments, getServerMode } from "./cloudStorage";

const ADDRESS = "0x" + "ab".repeat(20);
const NODE = {
  rpcUrl: "http://127.0.0.1:5001",
  token: "nodeTok",
  gatewayUrl: "http://127.0.0.1:8080",
  ipnsName: "k2k4rpersonal",
};

beforeEach(() => {
  const store = new Map<string, unknown>([["vaultKeeperPersonalNode", NODE]]);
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
  sendMessage.mockClear();
  publishToNode.mockReset();
  unpinFromNode.mockReset();
});

describe("popup cloud: personal node mode (self-hosting)", () => {
  it("getServerMode reports personal with the stored node and keeps public gateways as read fallback", async () => {
    const mode = await getServerMode();
    expect(mode).toEqual({ mode: "personal", node: NODE });
  });

  it("uploads fragments straight to the node, without any managed owner proof", async () => {
    publishToNode.mockResolvedValue("bafyOnNode");
    const [cid] = await uploadCloudFragments([new Uint8Array([1, 2, 3])], ADDRESS);
    expect(cid).toBe("bafyOnNode");
    expect(publishToNode).toHaveBeenCalledWith("http://127.0.0.1:5001", "nodeTok", "010203");
    expect(sendMessage).not.toHaveBeenCalled();
  });

  it("fails loud when the node is down: no fallback upload, no managed proof, error surfaces", async () => {
    publishToNode.mockRejectedValue(new Error("ipfs-node-unreachable"));
    await expect(uploadCloudFragments([new Uint8Array([1])], ADDRESS)).rejects.toThrow("ipfs-node-unreachable");
    expect(sendMessage).not.toHaveBeenCalled();
  });

  it("delete unpins on the node and never asks the managed API", async () => {
    unpinFromNode.mockResolvedValue(undefined);
    await deleteCloudFragments(["bafyOnNode"], ADDRESS);
    expect(unpinFromNode).toHaveBeenCalledWith("http://127.0.0.1:5001", "nodeTok", "bafyOnNode");
    expect(sendMessage).not.toHaveBeenCalled();
  });
});