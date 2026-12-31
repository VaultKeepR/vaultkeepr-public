import {describe, it, expect} from "vitest";
import {remoteOpensWith} from "./remoteGuard";

// Plain functions stand in for the loader: no mocking library, the loader is injected.
const derive = (async () => new Uint8Array(32)) as never;
const opens = (async () => ({})) as never;
const refuses = (msg: string) => (async () => { throw new Error(msg); }) as never;

describe("remoteOpensWith", () => {
  it("is true when the password opens the remote version", async () => {
    expect(await remoteOpensWith(opens, "cid-1", "pw", "sig", derive)).toBe(true);
  });

  it("is false on a wrong password (commitment check)", async () => {
    expect(await remoteOpensWith(refuses("Mot de passe incorrect."), "cid-1", "pw", "sig", derive)).toBe(false);
  });

  it("is false on a decrypt failure", async () => {
    expect(await remoteOpensWith(refuses("Déchiffrement impossible : mot de passe incorrect."), "cid-1", "pw", "sig", derive)).toBe(false);
  });

  it("rethrows any other failure, so the caller stops", async () => {
    await expect(remoteOpensWith(refuses("gateway down"), "cid-1", "pw", "sig", derive)).rejects.toThrow("gateway down");
  });
});
