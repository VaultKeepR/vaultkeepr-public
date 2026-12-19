import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createIpnsKey,
  publishIpnsName,
  publishToNode,
  resolveIpnsOnNode,
  setPersonalIpnsGateway,
} from "./ipns";

// The claim under test: in personal-node mode the sync address belongs to the NODE, under the fixed
// key name `vaultkeepr-vault`, not to the device that asks for it. A restored phone starts with no
// local state (`ipnsName` empty), asks the node for a key, and gets back the very address the node
// already publishes under. Nothing is derived and nothing is migrated.

const RPC = "http://127.0.0.1:5001";
const TOKEN = "abc123";
const KEY_NAME = "vaultkeepr-vault";
const NODE_KEY_ID = "k2k4r8lznodeexistingkey0000000000000000000000000000";
const FRESH_KEY_ID = "k2k4r8lzfreshkeyfromthisnode00000000000000000000000";
const CID_1 = "bafkreiftmg4gv5otc7qkt3tgwmz7zn5etxrnttv7hnauxgu3yr43mgg4le";
const CID_2 = "bafkreibd2h5gnnmyzebb2wdrhw4zbfq6t3cy2qjebhmlfxphyyhgdgmwoq";

type FakeNode = {
  keys: Map<string, string>;
  published: Map<string, string>;
  genCalls: string[];
  publishCalls: Array<{ key: string; cid: string }>;
};

/** A Kubo stand-in: key/gen refuses a name that exists, key/list shows it, publish goes to its Id. */
function fakeNode(opts: { withExistingKey: boolean }): FakeNode {
  const node: FakeNode = {
    keys: new Map(opts.withExistingKey ? [[KEY_NAME, NODE_KEY_ID]] : []),
    published: new Map(),
    genCalls: [],
    publishCalls: [],
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input));
      const q = url.searchParams;
      const json = (data: unknown, status = 200) =>
        new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
      if ((init?.headers as Record<string, string>)?.Authorization !== `Bearer ${TOKEN}`) {
        return new Response("Kubo RPC Access Denied", { status: 403 });
      }
      if (url.pathname.endsWith("/api/v0/key/gen")) {
        const name = String(q.get("arg"));
        node.genCalls.push(name);
        if (node.keys.has(name)) {
          // What kubo actually answers when the name is taken.
          return json({ Message: `key with name '${name}' already exists`, Code: 0 }, 500);
        }
        node.keys.set(name, FRESH_KEY_ID);
        return json({ Name: name, Id: FRESH_KEY_ID });
      }
      if (url.pathname.endsWith("/api/v0/key/list")) {
        return json({ Keys: [...node.keys].map(([Name, Id]) => ({ Name, Id })) });
      }
      if (url.pathname.endsWith("/api/v0/name/publish")) {
        const keyName = String(q.get("key"));
        const cid = String(q.get("arg")).replace("/ipfs/", "");
        const id = node.keys.get(keyName);
        if (!id) return json({ Message: "no key by that name" }, 500);
        node.publishCalls.push({ key: keyName, cid });
        node.published.set(id, cid);
        return json({ Name: id, Value: `/ipfs/${cid}` });
      }
      if (url.pathname.endsWith("/api/v0/name/resolve")) {
        const name = String(q.get("arg")).replace("/ipns/", "");
        const cid = node.published.get(name);
        if (!cid) return json({ Message: "could not resolve name" }, 500);
        return json({ Path: `/ipfs/${cid}` });
      }
      if (url.pathname.endsWith("/api/v0/add")) {
        return json({ Name: "vault.json", Hash: CID_1 });
      }
      return new Response("not found", { status: 404 });
    })
  );
  return node;
}

afterEach(() => {
  vi.unstubAllGlobals();
  setPersonalIpnsGateway("");
});

describe("personal node identity, the address belongs to the node", () => {
  it("returns the node's existing Id when key/gen refuses the name, and again on the next call", async () => {
    const node = fakeNode({ withExistingKey: true });
    // Two devices asking the node in turn: the first is the phone that was restored, the second is
    // the same phone after a restart with an empty cache. The node is the only source of truth.
    const restored = await createIpnsKey(RPC, TOKEN, KEY_NAME);
    const afterRestart = await createIpnsKey(RPC, TOKEN, KEY_NAME);
    expect(restored).toBe(NODE_KEY_ID);
    expect(afterRestart).toBe(NODE_KEY_ID);
    expect(node.genCalls).toEqual([KEY_NAME, KEY_NAME]);
    expect([...node.keys.values()]).toEqual([NODE_KEY_ID]); // nothing new was created
  });

  it("keeps publishing to that same Id, so the restored phone lands on the synced address", async () => {
    const node = fakeNode({ withExistingKey: true });
    const ipnsName = await createIpnsKey(RPC, TOKEN, KEY_NAME);
    // The publish call names the key, exactly like saveToIpfs does (ios/ipfsSync.ts, personal branch).
    await publishIpnsName(RPC, TOKEN, KEY_NAME, CID_1);
    expect(node.publishCalls).toEqual([{ key: KEY_NAME, cid: CID_1 }]);
    expect(await resolveIpnsOnNode(RPC, TOKEN, ipnsName)).toBe(CID_1);
    // A later save from either device overwrites the same record, it does not open a second one.
    await publishIpnsName(RPC, TOKEN, KEY_NAME, CID_2);
    expect(await resolveIpnsOnNode(RPC, TOKEN, ipnsName)).toBe(CID_2);
    expect(node.published.size).toBe(1);
  });

  it("creates the node's key only when the node has none, and reuses it afterwards", async () => {
    const node = fakeNode({ withExistingKey: false });
    const first = await createIpnsKey(RPC, TOKEN, KEY_NAME);
    const second = await createIpnsKey(RPC, TOKEN, KEY_NAME);
    expect(first).toBe(FRESH_KEY_ID);
    expect(second).toBe(FRESH_KEY_ID);
    expect(node.keys.size).toBe(1);
  });

  it("publishes the payload and the name in one save, under the node's key", async () => {
    const node = fakeNode({ withExistingKey: true });
    const ipnsName = await createIpnsKey(RPC, TOKEN, KEY_NAME);
    const cid = await publishToNode(RPC, TOKEN, '{"ciphertext":"x"}');
    await publishIpnsName(RPC, TOKEN, KEY_NAME, cid);
    expect(await resolveIpnsOnNode(RPC, TOKEN, ipnsName)).toBe(cid);
    expect(node.publishCalls.map((c) => c.key)).toEqual([KEY_NAME]);
  });
});
