/**
 * Joining an account from the popup, as pure steps. The screens call these and show the returned text key.
 * Only validated keys are returned: keyJoin.*, keyImport.refusedOtherAccount, common.error.
 */
export type Send = (message: Record<string, unknown>) => Promise<unknown>;

export type JoinCodeOutcome =
  | { kind: "joined" }
  | {
      kind: "error";
      textKey: "keyJoin.invalid" | "keyJoin.notFound" | "keyImport.refusedOtherAccount" | "common.error";
    };

export async function receiveJoinCode(send: Send, code: string): Promise<JoinCodeOutcome> {
  const res = (await send({ type: "KEY_JOIN_RECEIVE", code })) as { ok?: boolean; error?: string } | undefined;
  if (res?.ok) return { kind: "joined" };
  switch (res?.error) {
    case "invalid_code":
      return { kind: "error", textKey: "keyJoin.invalid" };
    case "not_found":
      return { kind: "error", textKey: "keyJoin.notFound" };
    case "other_account":
      return { kind: "error", textKey: "keyImport.refusedOtherAccount" };
    default:
      return { kind: "error", textKey: "common.error" };
  }
}

export type CreateCodeOutcome =
  | { kind: "code"; code: string }
  | { kind: "error"; textKey: "keyJoin.payloadUnverified" | "common.error" };

export async function createJoinCode(send: Send): Promise<CreateCodeOutcome> {
  const res = (await send({ type: "KEY_JOIN_CREATE" })) as
    | { ok?: boolean; code?: string; error?: string }
    | undefined;
  if (res?.ok && typeof res.code === "string") return { kind: "code", code: res.code };
  if (res?.error === "payload_unverified") {
    return { kind: "error", textKey: "keyJoin.payloadUnverified" };
  }
  return { kind: "error", textKey: "common.error" };
}
