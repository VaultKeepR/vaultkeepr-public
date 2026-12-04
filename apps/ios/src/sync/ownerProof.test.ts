// Argon2id derivations run at production parameters (t=3, m=64 MiB): far above the 5 s default
// on a loaded runner. Timeout is raised per file, not globally, so other tests keep the default.
import { vi as __vitestConfig } from "vitest";
__vitestConfig.setConfig({ testTimeout: 60_000 });
import {describe, it, expect, vi} from "vitest";

vi.mock("../storage/secretKeyStorage", () => ({
  getStoredSecretKey: vi.fn(), getOrCreateSecretKey: vi.fn(), setStoredSecretKey: vi.fn(), clearSecretKey: vi.fn(), readSecretKeyStrict: vi.fn()
}));

import {formatProofMessage, ownerProofOrNull, signOwnerProof} from "./ownerProof";
import {getStoredSecretKey} from "../storage/secretKeyStorage";
import {identityFromKey} from "./keyIdentity";

const ADDR = "0x1234567890abcdef1234567890abcdef12345678";
const NOW = 1_700_000_000_000;

describe("owner proof (mobile)", () => {
  it("writes the pinned format (the server and the extension pin the same string)", () => {
    expect(formatProofMessage(ADDR, "upload", NOW)).toBe(`VaultKeepR:${ADDR}:upload:${NOW}`);
  });

  it("signs the message with the identity and returns both parts", async () => {
    const identity = {address: ADDR, signMessage: async (args: {message: string}) => `sig:${args.message}`};
    const proof = await signOwnerProof(identity, "licence", NOW);
    expect(proof).toEqual({signature: `sig:VaultKeepR:${ADDR}:licence:${NOW}`, message: `VaultKeepR:${ADDR}:licence:${NOW}`});
  });

  it("uses the current time by default, so two proofs never share a message", async () => {
    const identity = {address: ADDR, signMessage: async (args: {message: string}) => args.message};
    const a = await signOwnerProof(identity, "upload");
    await new Promise((r) => setTimeout(r, 5));
    const b = await signOwnerProof(identity, "upload");
    expect(a.message).not.toBe(b.message);
  });
});

describe("owner proof of the account, from the key in the session", () => {
  it("signs the licence proof with this account's key, and gives null for another account", async () => {
    const key = "a".repeat(64);
    vi.mocked(getStoredSecretKey).mockResolvedValue(key);
    const owner = (await identityFromKey(key)).address;
    const proof = await ownerProofOrNull(owner, "licence");
    expect(proof?.message.startsWith(`VaultKeepR:${owner}:licence:`)).toBe(true);
    expect(await ownerProofOrNull("0x1111111111111111111111111111111111111111", "licence")).toBeNull();
  });

  it("no readable key gives null", async () => {
    vi.mocked(getStoredSecretKey).mockResolvedValue(null);
    expect(await ownerProofOrNull("0x1111111111111111111111111111111111111111", "licence")).toBeNull();
  });
});
