/**
 * On-device benchmark of the hybrid construction.
 *
 * Nothing here is imported by a product screen: the dev screens and the bench
 * script call it, so the numbers the owner collects describe exactly the code
 * path an unlock would take (derive identity, ML-KEM decapsulate, X25519,
 * HKDF, XChaCha20-Poly1305), not a synthetic subset.
 *
 * Timing uses `performance.now` when the platform has one and falls back to
 * `Date.now`, which is enough for millisecond-scale operations measured over
 * several iterations.
 */
import {
  createHybridEnvelope,
  decryptHybridEnvelope,
  hybridEnvelopeEncodedLength
} from "./hybridEnvelope";
import {
  deriveHybridIdentity,
  hybridDecapsulate,
  hybridEncapsulate,
  hybridKeygen
} from "./hybrid";
import { isPqHybridWriteEnabled, setPqHybridWriteEnabled } from "./flags";
import { generateMasterKey } from "../crypto";

export interface PqBenchResult {
  /** Iterations per measured operation. */
  iterations: number;
  keygenMs: number;
  encapsulateMs: number;
  decapsulateMs: number;
  /** Hybrid envelope creation (identity derivation included). */
  envelopeCreateMs: number;
  /** Hybrid envelope open (identity derivation included). */
  envelopeOpenMs: number;
  /** End-to-end: derive identity from material, open the envelope. */
  unlockMs: number;
  envelopeBytes: number;
  envelopeBase64Chars: number;
  masterKeyBytes: number;
}

export interface PqBenchOptions {
  iterations?: number;
  /** Called between iterations so a UI can repaint and the user sees progress. */
  onProgress?: (done: number, total: number) => void;
}

function now(): number {
  const perf = typeof performance !== "undefined" ? performance : undefined;
  if (perf && typeof perf.now === "function") return perf.now();
  return Date.now();
}

function timeIt(iterations: number, fn: (i: number) => void): number {
  const start = now();
  for (let i = 0; i < iterations; i++) fn(i);
  return (now() - start) / iterations;
}

/**
 * Runs the benchmark. Blocking by design (the point is to measure the crypto),
 * so a caller on a phone must run it outside the render path, e.g. after a
 * press handler yields, and show the result when the promise resolves.
 */
export async function runPqHybridBench(
opts: PqBenchOptions = {})
: Promise<PqBenchResult> {
  const iterations = Math.max(1, Math.min(50, opts.iterations ?? 5));
  const material = generateMasterKey();
  const recipient = deriveHybridIdentity(material);
  const masterKey = generateMasterKey();

  const keygenMs = timeIt(iterations, () => {
    hybridKeygen();
  });

  const encapsulations = Array.from({ length: iterations }, () =>
  hybridEncapsulate(recipient.publicKey)
  );
  let encapsulateMs = 0;
  {
    const start = now();
    for (let i = 0; i < iterations; i++) {
      hybridEncapsulate(recipient.publicKey);
      opts.onProgress?.(i + 1, iterations);
      await Promise.resolve();
    }
    encapsulateMs = (now() - start) / iterations;
  }

  const decapsulateMs = timeIt(iterations, (i) => {
    hybridDecapsulate(
      recipient.secretKey,
      encapsulations[i % encapsulations.length].cipherText,
      recipient.publicKey
    );
  });

  const envelopeCreateMs = timeIt(iterations, () => {
    createHybridEnvelope(masterKey, recipient.publicKey);
  });

  const envelope = createHybridEnvelope(masterKey, recipient.publicKey);
  const envelopeOpenMs = timeIt(iterations, () => {
    decryptHybridEnvelope(envelope, recipient.secretKey, recipient.publicKey);
  });

  const unlockMs = timeIt(iterations, () => {
    const identity = deriveHybridIdentity(material);
    decryptHybridEnvelope(envelope, identity.secretKey, identity.publicKey);
  });

  return {
    iterations,
    keygenMs,
    encapsulateMs,
    decapsulateMs,
    envelopeCreateMs,
    envelopeOpenMs,
    unlockMs,
    envelopeBytes: hybridEnvelopeEncodedLength(masterKey.length),
    envelopeBase64Chars: envelope.b.length,
    masterKeyBytes: masterKey.length
  };
}

/**
 * Dev switch used by the bench screen to exercise the v5 write path. Kept here
 * so the screen does not import the flag module directly with a truthy default.
 */
export function enableHybridWritesForBench(enabled: boolean): void {
  setPqHybridWriteEnabled(enabled);
}

export function hybridWritesAreOn(): boolean {
  return isPqHybridWriteEnabled();
}
