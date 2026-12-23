import { describe, it, expect, vi } from "vitest";
import { createJoinCode, receiveJoinCode } from "../../popup-src/src/lib/keyJoinFlow";

const CODE = "ABCDE-FGHJK-MNPQR-STVWX";

describe("join steps for the popup", () => {
  it("reports a joined device and sends only the code", async () => {
    const send = vi.fn(async () => ({ ok: true, action: "join_with_file_key" }));

    expect(await receiveJoinCode(send, CODE)).toEqual({ kind: "joined" });
    expect(send).toHaveBeenCalledWith({ type: "KEY_JOIN_RECEIVE", code: CODE });
  });

  it("maps each refusal to its validated text key", async () => {
    const cases: Array<[string, string]> = [
      ["invalid_code", "keyJoin.invalid"],
      ["not_found", "keyJoin.notFound"],
      ["other_account", "keyImport.refusedOtherAccount"],
      ["failed", "common.error"],
    ];
    for (const [error, textKey] of cases) {
      const send = vi.fn(async () => ({ ok: false, error }));
      expect(await receiveJoinCode(send, CODE)).toEqual({ kind: "error", textKey });
    }
  });

  it("treats a missing answer as a failure", async () => {
    const send = vi.fn(async () => undefined);
    expect(await receiveJoinCode(send, CODE)).toEqual({ kind: "error", textKey: "common.error" });
  });

  it("returns the code to show, and an error when this device has no key", async () => {
    expect(await createJoinCode(vi.fn(async () => ({ ok: true, code: CODE })))).toEqual({ kind: "code", code: CODE });
    expect(await createJoinCode(vi.fn(async () => ({ ok: false, error: "no_key" })))).toEqual({
      kind: "error",
      textKey: "common.error"
    });
  });

  it("maps a published vault that cannot be verified with the account key to its own message", async () => {
    expect(
      await createJoinCode(vi.fn(async () => ({ ok: false, error: "payload_unverified" })))
    ).toEqual({ kind: "error", textKey: "keyJoin.payloadUnverified" });
    expect(await createJoinCode(vi.fn(async () => undefined))).toEqual({
      kind: "error",
      textKey: "common.error"
    });
  });
});
