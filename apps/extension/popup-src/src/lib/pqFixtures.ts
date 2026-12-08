/**
 * Dev-only interchange format for post-quantum vault payloads.
 *
 * The self-test proves the extension can read what the core / CLI write. This
 * module adds the other direction: build the exact payload an extension popup
 * would store (a hybrid envelope plus its salt), hand it out as one JSON
 * document, and open a document produced by another VaultKeepR client.
 *
 * The document holds a disposable password on purpose: it is a test fixture,
 * never a real vault. Nothing here touches storage, IPFS or the network.
 */
import {
  createEmptyVault,
  addEntry,
  createVaultPayloadForMobile,
  deriveKeyFromPasswordArgon2,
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

/** Disposable password of every fixture this module produces. */
export const PQ_FIXTURE_PASSWORD = "pq-selftest-fixture-2026-12-05";

/** One portable payload document. Same shape as the iOS / CLI fixtures. */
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
 * Produces the payload the extension writes for a fresh vault: a v5 hybrid
 * envelope. Development builds only, in-memory only.
 */
export function buildExtensionHybridFixture(): PqFixtureDocument {
  if (!inDevBuild()) {
    throw new Error("The post-quantum fixture builder only runs in a development build");
  }
  const salt = generateSaltArgon2();
  const saltHex = bytesToHex(salt);
  const passwordKey = deriveKeyFromPasswordArgon2(PQ_FIXTURE_PASSWORD, salt);
  // Same gate as any hybrid write: the operator turns it on for this build.
  // Restored below, so building a fixture leaves the popup as it was found.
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
      "Produced by the VaultKeepR extension (popup) with createVaultPayloadForMobile " +
      "mode hybrid-envelope. Disposable test vault, test-only password.",
    origin: "extension popup createVaultPayloadForMobile({ mode: 'hybrid-envelope' })",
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

/** Opens a fixture with the extension's own decryption path. */
export async function openFixture(
fixture: PqFixtureDocument,
deriveKey: DerivePasswordKeyFn = async (password, salt) =>
  deriveKeyFromPasswordArgon2(password, salt))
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
