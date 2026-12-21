import { describe, it, expect } from "vitest";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { checkDatedCidUpdate, checkDatedOwnerProof, isDatedMessage, OWNER_ACTIONS } from "./ownerProof";
import { formatProofMessage, PROOF_WINDOW_MS } from "./proofMessage";

const NOW = 1_700_000_000_000;
// Keys are generated for each run: no key literal in the repository.
const owner = privateKeyToAccount(generatePrivateKey());
const stranger = privateKeyToAccount(generatePrivateKey());

async function proof(action: string, timestampMs: number, signer = owner, named = owner.address) {
  const message = formatProofMessage(named, action, timestampMs);
  const signature = await signer.signMessage({ message });
  return { message, signature };
}

describe("dated owner proof (server)", () => {
  it("accepts a proof the account signed, for an action the route accepts, inside the window", async () => {
    const p = await proof("upload", NOW);
    await expect(
      checkDatedOwnerProof({ owner: owner.address, ...p, allowed: OWNER_ACTIONS.upload, nowMs: NOW })
    ).resolves.toEqual({ ok: true, mode: "dated" });
  });

  it("refuses an action the route does not accept (a read proof cannot write)", async () => {
    const p = await proof("read", NOW);
    await expect(
      checkDatedOwnerProof({ owner: owner.address, ...p, allowed: OWNER_ACTIONS.upload, nowMs: NOW })
    ).resolves.toEqual({ ok: false, reason: "action" });
  });

  it("refuses a proof outside the five-minute window, on either side", async () => {
    const old = await proof("upload", NOW - PROOF_WINDOW_MS - 1);
    const future = await proof("upload", NOW + PROOF_WINDOW_MS + 1);
    await expect(
      checkDatedOwnerProof({ owner: owner.address, ...old, allowed: OWNER_ACTIONS.upload, nowMs: NOW })
    ).resolves.toEqual({ ok: false, reason: "stale" });
    await expect(
      checkDatedOwnerProof({ owner: owner.address, ...future, allowed: OWNER_ACTIONS.upload, nowMs: NOW })
    ).resolves.toEqual({ ok: false, reason: "stale" });
  });

  it("refuses a proof that names another account", async () => {
    const p = await proof("upload", NOW, owner, stranger.address);
    await expect(
      checkDatedOwnerProof({ owner: owner.address, ...p, allowed: OWNER_ACTIONS.upload, nowMs: NOW })
    ).resolves.toEqual({ ok: false, reason: "address" });
  });

  it("refuses a proof signed by someone else, even if it names the account", async () => {
    const p = await proof("upload", NOW, stranger, owner.address);
    await expect(
      checkDatedOwnerProof({ owner: owner.address, ...p, allowed: OWNER_ACTIONS.upload, nowMs: NOW })
    ).resolves.toEqual({ ok: false, reason: "signature" });
  });

  it("refuses a message changed after signing", async () => {
    const p = await proof("upload", NOW);
    const changed = formatProofMessage(owner.address, "upload", NOW + 1);
    await expect(
      checkDatedOwnerProof({ owner: owner.address, message: changed, signature: p.signature, allowed: OWNER_ACTIONS.upload, nowMs: NOW })
    ).resolves.toEqual({ ok: false, reason: "signature" });
  });

  it("leaves a message that is not dated to the route's legacy rule", async () => {
    const legacy = await owner.signMessage({ message: `VaultKeepR:${owner.address}` });
    await expect(
      checkDatedOwnerProof({ owner: owner.address, message: `VaultKeepR:${owner.address}`, signature: legacy, allowed: OWNER_ACTIONS.upload, nowMs: NOW })
    ).resolves.toEqual({ ok: false, reason: "not-dated" });
  });

  it("each alias route accepts its own action, and the generic 'alias' of the mobile client", () => {
    expect(OWNER_ACTIONS.aliasList).toEqual(["alias", "alias-list"]);
    expect(OWNER_ACTIONS.aliasCreate).toEqual(expect.arrayContaining(["alias-create", "alias-entry"]));
    expect(OWNER_ACTIONS.aliasMain).toEqual(["alias", "alias-main"]);
    expect(OWNER_ACTIONS.aliasToggle).toEqual(["alias", "alias-toggle"]);
    expect(OWNER_ACTIONS.aliasDelete).toEqual(["alias", "alias-delete"]);
  });
});

describe("dated pointer update (server)", () => {
  it("accepts an update the account signed, for the CID it names, inside the window", async () => {
    const message = `VaultKeepR CID Update:bafyTest123:${NOW}`;
    const signature = await owner.signMessage({ message });
    await expect(
      checkDatedCidUpdate({ owner: owner.address, cid: "bafyTest123", signature, message, nowMs: NOW })
    ).resolves.toEqual({ ok: true, mode: "dated" });
  });

  it("refuses an update for another CID than the one named in the message", async () => {
    const message = `VaultKeepR CID Update:bafyOld:${NOW}`;
    const signature = await owner.signMessage({ message });
    await expect(
      checkDatedCidUpdate({ owner: owner.address, cid: "bafyNew", signature, message, nowMs: NOW })
    ).resolves.toEqual({ ok: false, reason: "cid" });
  });

  it("refuses an old update: a captured signature cannot move the pointer back later", async () => {
    const message = `VaultKeepR CID Update:bafyTest123:${NOW - PROOF_WINDOW_MS - 1}`;
    const signature = await owner.signMessage({ message });
    await expect(
      checkDatedCidUpdate({ owner: owner.address, cid: "bafyTest123", signature, message, nowMs: NOW })
    ).resolves.toEqual({ ok: false, reason: "stale" });
  });

  it("refuses an update signed by someone else", async () => {
    const message = `VaultKeepR CID Update:bafyTest123:${NOW}`;
    const signature = await stranger.signMessage({ message });
    await expect(
      checkDatedCidUpdate({ owner: owner.address, cid: "bafyTest123", signature, message, nowMs: NOW })
    ).resolves.toEqual({ ok: false, reason: "signature" });
  });

  it("leaves the legacy exact message to the legacy rule", async () => {
    const message = "VaultKeepR CID Update:bafyTest123";
    const signature = await owner.signMessage({ message });
    await expect(
      checkDatedCidUpdate({ owner: owner.address, cid: "bafyTest123", signature, message, nowMs: NOW })
    ).resolves.toEqual({ ok: false, reason: "not-dated" });
  });

  it("tells a dated message from a legacy one, for any kind", () => {
    expect(isDatedMessage(formatProofMessage(owner.address, "read", NOW))).toBe(true);
    expect(isDatedMessage(`VaultKeepR CID Update:bafyTest123:${NOW}`)).toBe(true);
    expect(isDatedMessage(`VaultKeepR:${owner.address}`)).toBe(false);
    expect(isDatedMessage("VaultKeepR CID Update:bafyTest123")).toBe(false);
  });
});
