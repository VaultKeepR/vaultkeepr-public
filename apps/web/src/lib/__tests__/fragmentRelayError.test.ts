import { describe, it, expect } from "vitest";
import { ContractFunctionExecutionError, ContractFunctionRevertedError, encodeErrorResult, keccak256, toHex, type BaseError } from "viem";
import { FRAGMENT_RELAY_ABI } from "../fragmentContractAbi";
import { isInvalidNonceRevert, INVALID_NONCE_SELECTOR } from "../fragmentRelayError";

// Real viem error objects only for the shape tests (no hand-made viem
// lookalikes): the detector must handle the shapes viem 2.56 actually
// produces. Plain-object unit cases are used only to pin individual reads
// (data vs raw vs signature, record placement, identity, fail-closed).
const abiWithoutErrorItem = FRAGMENT_RELAY_ABI.filter((item) => item.type !== "error");
const INVALID_SIGNATURE_SELECTOR = keccak256(toHex("InvalidSignature()")).slice(0, 10);
const SELECTOR_WITH_ARGS = `0x756688fe${"00".repeat(32)}`;

function reverted(abi: readonly unknown[], data: string) {
  return new ContractFunctionRevertedError({ abi: abi as never, functionName: "storeFragmentMeta", data: data as `0x${string}` });
}

function execution(cause: unknown, abi: readonly unknown[]) {
  return new ContractFunctionExecutionError(cause as BaseError, { abi: abi as never, args: [], functionName: "storeFragmentMeta" });
}

function reasonRevert(reason: string) {
  const data = encodeErrorResult({
    abi: [{ type: "error", name: "Error", inputs: [{ name: "message", type: "string" }] }],
    errorName: "Error",
    args: [reason]
  });
  return reverted(FRAGMENT_RELAY_ABI, data);
}

// Bounded cycle: a chain of proxies whose `cause` reads are counted; the
// getter throws after BUDGET reads. A missing or broken cycle guard therefore
// fails by ASSERTION in milliseconds (read count over budget), never by an
// external timeout or a wedged runner.
function boundedCycle(nodeCount: number, markerRaw?: string) {
  const BUDGET = 64;
  let causeReads = 0;
  const targets: Record<string, unknown>[] = Array.from({ length: nodeCount }, () => ({}));
  const proxies = targets.map(
    (target) =>
      new Proxy(target, {
        get(t, prop, receiver) {
          if (prop === "cause") {
            causeReads += 1;
            if (causeReads > BUDGET) throw new Error("bounded-cycle read budget exceeded");
          }
          return Reflect.get(t, prop, receiver);
        }
      })
  );
  for (let i = 0; i < nodeCount; i += 1) {
    targets[i].cause = proxies[(i + 1) % nodeCount];
  }
  if (markerRaw !== undefined) targets[1 % nodeCount].raw = markerRaw;
  return { head: proxies[0], causeReads: () => causeReads };
}

describe("isInvalidNonceRevert (strict matching, real viem shapes)", () => {
  it("pins the selector to keccak256(\"InvalidNonce()\")[0..4]", () => {
    expect(INVALID_NONCE_SELECTOR).toBe(keccak256(toHex("InvalidNonce()")).slice(0, 10));
    expect(INVALID_NONCE_SELECTOR).toBe("0x756688fe");
  });

  it("detects the ABI-decoded shape: data.errorName on the wrapped reverted error", () => {
    const revertedError = reverted(FRAGMENT_RELAY_ABI, INVALID_NONCE_SELECTOR);
    const execError = execution(revertedError, FRAGMENT_RELAY_ABI);
    expect(isInvalidNonceRevert(execError)).toBe(true);
    expect(isInvalidNonceRevert(revertedError)).toBe(true);
  });

  it("detects the selector-only shape when the ABI cannot decode the error (raw/signature properties)", () => {
    const revertedError = reverted(abiWithoutErrorItem, INVALID_NONCE_SELECTOR);
    const execError = execution(revertedError, abiWithoutErrorItem);
    expect(isInvalidNonceRevert(execError)).toBe(true);
    expect(isInvalidNonceRevert(revertedError)).toBe(true);
  });

  it("detects genuine InvalidNonce revert data carrying trailing ABI argument bytes", () => {
    const revertedError = reverted(abiWithoutErrorItem, SELECTOR_WITH_ARGS);
    expect(isInvalidNonceRevert(revertedError)).toBe(true);
    expect(isInvalidNonceRevert(execution(revertedError, abiWithoutErrorItem))).toBe(true);
    expect(isInvalidNonceRevert({ raw: SELECTOR_WITH_ARGS })).toBe(true);
  });

  it("normalizes hex letter case deliberately (data and prefix), keep the decoded name case-sensitive", () => {
    expect(isInvalidNonceRevert({ raw: "0x756688FE" })).toBe(true);
    expect(isInvalidNonceRevert({ raw: "0X756688FE" })).toBe(true);
    expect(isInvalidNonceRevert({ signature: "0x756688FE" })).toBe(true);
    const upper = reverted(abiWithoutErrorItem, "0x756688FE");
    expect(isInvalidNonceRevert(upper)).toBe(true);
  });

  it("returns false for unrelated failures", () => {
    expect(isInvalidNonceRevert(new Error("rpc down"))).toBe(false);
    expect(isInvalidNonceRevert(execution(new Error("rpc down"), FRAGMENT_RELAY_ABI))).toBe(false);
    const otherSelector = reverted(FRAGMENT_RELAY_ABI, INVALID_SIGNATURE_SELECTOR);
    expect(isInvalidNonceRevert(execution(otherSelector, FRAGMENT_RELAY_ABI))).toBe(false);
    expect(isInvalidNonceRevert(null)).toBe(false);
    expect(isInvalidNonceRevert(undefined)).toBe(false);
  });

  it("returns false for a decoded Error(string) reason revert (real viem shape)", () => {
    const revertedError = reasonRevert("Pausable: paused");
    expect((revertedError.data as { errorName?: string } | null)?.errorName).toBe("Error");
    expect(isInvalidNonceRevert(revertedError)).toBe(false);
    expect(isInvalidNonceRevert(execution(revertedError, FRAGMENT_RELAY_ABI))).toBe(false);
  });

  it("returns false for a decoded Panic revert (real viem shape)", () => {
    const data = encodeErrorResult({
      abi: [{ type: "error", name: "Panic", inputs: [{ name: "code", type: "uint256" }] }],
      errorName: "Panic",
      args: [BigInt(1)]
    });
    const revertedError = reverted(FRAGMENT_RELAY_ABI, data);
    expect((revertedError.data as { errorName?: string } | null)?.errorName).toBe("Panic");
    expect(isInvalidNonceRevert(revertedError)).toBe(false);
  });

  it("returns false for a decoded custom error with another name (real viem shape)", () => {
    const unauthorized = { type: "error", name: "Unauthorized", inputs: [] } as const;
    const abi = [...FRAGMENT_RELAY_ABI, unauthorized];
    const selector = keccak256(toHex("Unauthorized()")).slice(0, 10);
    const revertedError = reverted(abi, selector);
    expect((revertedError.data as { errorName?: string } | null)?.errorName).toBe("Unauthorized");
    expect(isInvalidNonceRevert(revertedError)).toBe(false);
  });

  it("accepts only the exact case-sensitive decoded name InvalidNonce (no includes/startsWith/case folding)", () => {
    for (const name of ["InvalidNonceV2", "NotInvalidNonce", "XInvalidNonce", "invalidnonce", "INVALIDNONCE"]) {
      const abi = [...FRAGMENT_RELAY_ABI, { type: "error", name, inputs: [] } as const];
      const selector = keccak256(toHex(`${name}()`)).slice(0, 10);
      const revertedError = reverted(abi, selector);
      expect((revertedError.data as { errorName?: string } | null)?.errorName).toBe(name);
      expect(isInvalidNonceRevert(revertedError)).toBe(false);
      expect(isInvalidNonceRevert(execution(revertedError, abi))).toBe(false);
    }
  });

  it("reads the decoded name from the data object, not from the error record itself", () => {
    expect(
      isInvalidNonceRevert({ errorName: "InvalidNonce", data: { errorName: "Error" }, raw: `0x08c379a0${"00".repeat(32)}` })
    ).toBe(false);
  });

  it("never matches message text: shortMessage and reason are not consulted", () => {
    expect(isInvalidNonceRevert({ shortMessage: `reverted with the following signature:\n${INVALID_NONCE_SELECTOR}` })).toBe(false);
    expect(isInvalidNonceRevert({ shortMessage: "reverted: InvalidNonce" })).toBe(false);
    expect(isInvalidNonceRevert({ reason: "x 0x756688fe" })).toBe(false);
    // Real viem shape: Error(string) whose reason text contains the selector.
    const revertedError = reasonRevert("x 0x756688fe");
    expect(revertedError.reason).toBe("x 0x756688fe");
    expect(isInvalidNonceRevert(revertedError)).toBe(false);
    expect(isInvalidNonceRevert(execution(revertedError, FRAGMENT_RELAY_ABI))).toBe(false);
    // Reason text that is exactly the error name.
    const namedReason = reasonRevert("InvalidNonce");
    expect(isInvalidNonceRevert(namedReason)).toBe(false);
  });

  it("parses the selector only from well-formed revert data, at the start, with no substring matching", () => {
    expect(isInvalidNonceRevert({ data: SELECTOR_WITH_ARGS })).toBe(true);
    expect(isInvalidNonceRevert({ signature: INVALID_NONCE_SELECTOR })).toBe(true);
    expect(isInvalidNonceRevert({ raw: "0x756688ff" })).toBe(false); // off-by-one selector
    expect(isInvalidNonceRevert({ raw: "0xdeadbeef756688fe" })).toBe(false); // not at the start
    expect(isInvalidNonceRevert({ raw: `${INVALID_SIGNATURE_SELECTOR}${"00".repeat(28)}` })).toBe(false); // other selector
    expect(isInvalidNonceRevert({ raw: "0x756688f" })).toBe(false); // odd length
    expect(isInvalidNonceRevert({ raw: "0x" })).toBe(false); // empty
    expect(isInvalidNonceRevert({ raw: "0x756688feZZ" })).toBe(false); // trailing non-hex
    expect(isInvalidNonceRevert({ raw: " 0x756688fe" })).toBe(false); // leading space
    expect(isInvalidNonceRevert({ raw: "x 0x756688fe" })).toBe(false); // text, not data
    expect(isInvalidNonceRevert({ raw: 0x756688fe })).toBe(false); // number, not a string
    expect(isInvalidNonceRevert({ cause: { data: SELECTOR_WITH_ARGS } })).toBe(true); // deeper record via the walk
  });

  it("detects the marker on the root record and at depth 3 in a real viem-shaped chain", () => {
    // Root record carries the decoded data itself.
    expect(isInvalidNonceRevert({ data: { errorName: "InvalidNonce" } })).toBe(true);
    expect(isInvalidNonceRevert({ raw: SELECTOR_WITH_ARGS })).toBe(true);
    // Marker at depth 3: three nested execution errors around the reverted error.
    const inner = reverted(FRAGMENT_RELAY_ABI, INVALID_NONCE_SELECTOR);
    const depth1 = execution(inner, FRAGMENT_RELAY_ABI);
    const depth2 = execution(depth1, FRAGMENT_RELAY_ABI);
    const depth3 = execution(depth2, FRAGMENT_RELAY_ABI);
    expect(isInvalidNonceRevert(depth3)).toBe(true);
    // Marker only on the depth-1 cause (execution-wrapped reverted error).
    expect(isInvalidNonceRevert(depth1)).toBe(true);
  });

  it("cycle guard is identity-based, not String(node)-based", () => {
    const a: Record<string, unknown> = {};
    const b: Record<string, unknown> = { raw: SELECTOR_WITH_ARGS };
    a.cause = b;
    expect(String(a)).toBe(String(b)); // both "[object Object]"
    expect(isInvalidNonceRevert(a)).toBe(true);
  });

  it("bounded cycles terminate within a read budget (assertion-bounded, no external timeout)", () => {
    for (const nodeCount of [1, 2, 3, 5]) {
      const { head, causeReads } = boundedCycle(nodeCount);
      expect(isInvalidNonceRevert(head)).toBe(false);
      expect(causeReads()).toBeLessThanOrEqual(nodeCount + 1);
    }
  });

  it("bounded cycle carrying the marker still matches within the budget", () => {
    const { head, causeReads } = boundedCycle(3, SELECTOR_WITH_ARGS);
    expect(isInvalidNonceRevert(head)).toBe(true);
    expect(causeReads()).toBeLessThanOrEqual(4);
  });

  it("fails closed on throwing getters, Proxy traps and revoked Proxies (no rethrow, never true)", () => {
    const throwing = (prop: string) => {
      const o: Record<string, unknown> = {};
      Object.defineProperty(o, prop, {
        get() {
          throw new Error(`boom:${prop}`);
        }
      });
      return o;
    };
    for (const prop of ["data", "raw", "signature", "cause"]) {
      const evil = throwing(prop);
      expect(() => isInvalidNonceRevert(evil)).not.toThrow();
      expect(isInvalidNonceRevert(evil)).toBe(false);
    }
    const evilName = {
      data: {
        get errorName(): string {
          throw new Error("boom:errorName");
        }
      }
    };
    expect(() => isInvalidNonceRevert(evilName)).not.toThrow();
    expect(isInvalidNonceRevert(evilName)).toBe(false);

    const trapping = new Proxy({}, {
      get() {
        throw new Error("boom:trap");
      }
    });
    expect(() => isInvalidNonceRevert(trapping)).not.toThrow();
    expect(isInvalidNonceRevert(trapping)).toBe(false);

    const revocable = Proxy.revocable({}, {});
    revocable.revoke();
    expect(() => isInvalidNonceRevert(revocable.proxy)).not.toThrow();
    expect(isInvalidNonceRevert(revocable.proxy)).toBe(false);
  });

  it("returns false for non-object inputs (string, number, boolean, null, undefined, symbol)", () => {
    expect(isInvalidNonceRevert(SELECTOR_WITH_ARGS)).toBe(false);
    expect(isInvalidNonceRevert(42)).toBe(false);
    expect(isInvalidNonceRevert(true)).toBe(false);
    expect(isInvalidNonceRevert(null)).toBe(false);
    expect(isInvalidNonceRevert(undefined)).toBe(false);
    expect(isInvalidNonceRevert(Symbol("x"))).toBe(false);
  });
});
