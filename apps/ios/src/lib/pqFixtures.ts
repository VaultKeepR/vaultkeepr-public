/**
 * Dev-only interchange format for post-quantum vault payloads.
 *
 * This is the iOS half of the fixture bridge the extension popup already has:
 * paste a document produced by another VaultKeepR client (extension, CLI) and
 * open it here with the app's own unlock path, or build the payload this app
 * would store and hand it out as one JSON document so another client can open
 * it. Both directions run on a disposable vault, in memory, with a disposable
 * password: nothing here touches the real vault, storage, IPFS or the network.
 *
 * The password derivation is injected: the app derives keys in the Argon2
 * WebView, so the caller passes the same `deriveKey` the unlock path uses.
 */
import {
  addEntry,
  createEmptyVault,
  createVaultPayloadForMobile,
  generateSaltArgon2,
  isPqHybridWriteEnabled,
  openVaultPayloadOnMobile,
  setPqHybridWriteEnabled,
  type DerivePasswordKeyFn,
  type EnvelopeAlgorithm,
  type MobileWrittenPayload
} from "@vaultkeepr/core";
import { bytesToHex } from "@noble/hashes/utils.js";

declare const __DEV__: boolean | undefined;

/** Disposable password of every fixture, shared with the extension module. */
export const PQ_FIXTURE_PASSWORD = "pq-selftest-fixture-2026-12-05";

/** One portable payload document. Same shape as the extension / CLI fixtures. */
export interface PqFixtureDocument {
  note: string;
  origin: string;
  password: string;
  saltHex: string;
  payload: MobileWrittenPayload;
}

export interface OpenedPqFixture {
  entries: number;
  algorithm: EnvelopeAlgorithm | null;
  version: number;
}

function inDevBuild(): boolean {
  return typeof __DEV__ === "boolean" && __DEV__;
}

/** The disposable vault every fixture carries: one entry, no user data. */
export function buildFixtureVaultJson(): string {
  let vault = createEmptyVault();
  vault = addEntry(vault, {
    title: "PQ interop",
    url: "https://self-test.vaultkeepr.xyz",
    username: "pq-interop-user",
    password: "pq-interop-disposable-password"
  });
  return JSON.stringify(vault);
}

/**
 * Produces the payload this app writes for a fresh vault: a v5 hybrid
 * envelope. Development builds only, in-memory only.
 */
export async function buildIosHybridFixture(
deriveKey: DerivePasswordKeyFn)
: Promise<PqFixtureDocument> {
  if (!inDevBuild()) {
    throw new Error("The post-quantum fixture builder only runs in a development build");
  }
  const salt = generateSaltArgon2();
  const saltHex = bytesToHex(salt);
  const passwordKey = await deriveKey(PQ_FIXTURE_PASSWORD, salt);
  // Same gate as any hybrid write: the operator turns it on for this build.
  // Restored below, so building a fixture leaves the app as it was found.
  const previousFlag = isPqHybridWriteEnabled();
  let written: ReturnType<typeof createVaultPayloadForMobile>;
  try {
    setPqHybridWriteEnabled(true);
    written = createVaultPayloadForMobile(buildFixtureVaultJson(), passwordKey, {
      mode: "hybrid-envelope"
    });
  } finally {
    setPqHybridWriteEnabled(previousFlag);
  }
  if (written.construction !== "hybrid-envelope") {
    throw new Error(`fixture construction is ${written.construction}, expected hybrid-envelope`);
  }
  return {
    note:
      "Produced by the VaultKeepR iOS app with createVaultPayloadForMobile " +
      "mode hybrid-envelope. Disposable test vault, test-only password.",
    origin: "iOS app createVaultPayloadForMobile({ mode: 'hybrid-envelope' })",
    password: PQ_FIXTURE_PASSWORD,
    saltHex,
    payload: written.payload
  };
}

export function serializeFixture(fixture: PqFixtureDocument): string {
  return `${JSON.stringify(fixture, null, 2)}\n`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Reads a fixture document produced by any VaultKeepR client. */
export function parseFixture(text: string): PqFixtureDocument {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("Not JSON: paste the whole fixture document");
  }
  if (!isRecord(parsed)) throw new Error("The fixture is not a JSON object");
  const { password, saltHex, payload } = parsed;
  if (typeof password !== "string" || password.length === 0) {
    throw new Error("The fixture has no disposable password");
  }
  if (typeof saltHex !== "string" || !/^[0-9a-f]+$/i.test(saltHex)) {
    throw new Error("The fixture has no hexadecimal salt");
  }
  if (!isRecord(payload)) throw new Error("The fixture has no payload object");
  if (typeof payload.ciphertext !== "string" || typeof payload.nonce !== "string") {
    throw new Error("The fixture payload has no ciphertext or nonce");
  }
  return {
    note: typeof parsed.note === "string" ? parsed.note : "",
    origin: typeof parsed.origin === "string" ? parsed.origin : "unknown client",
    password,
    saltHex,
    payload: payload as unknown as MobileWrittenPayload
  };
}

/** Opens a fixture with the app's own unlock path. */
export async function openFixture(
fixture: PqFixtureDocument,
deriveKey: DerivePasswordKeyFn)
: Promise<OpenedPqFixture> {
  const opened = await openVaultPayloadOnMobile(
    JSON.stringify({ ...fixture.payload, saltHex: fixture.saltHex }),
    fixture.password,
    fixture.saltHex,
    deriveKey
  );
  return {
    entries: opened.vault.entries.length,
    algorithm: opened.algorithm,
    version: opened.version
  };
}

/** One line for the dev panel, e.g. `Opened: v5, x25519-ml-kem-768-hkdf-sha256, 1 entry`. */
export function formatOpenedFixture(opened: OpenedPqFixture): string {
  const entries = `${opened.entries} ${opened.entries === 1 ? "entry" : "entries"}`;
  return `Opened: v${opened.version}, ${opened.algorithm ?? "no-envelope"}, ${entries}`;
}
