export declare const PRF_ENVELOPES_STORAGE_KEY: string;

export declare function sanitizeEnvelopeMap(
  raw: unknown
): Record<string, string>;

export declare function upsertEnvelope(
  map: unknown,
  credentialId: string,
  blob: unknown
): Record<string, string>;

export declare function removeEnvelope(
  map: unknown,
  credentialId: string
): Record<string, string>;

export declare function envelopeKid(blob: unknown): string | null;

export declare function resolvePrfCachedPassword(options?: {
  envelopes?: unknown;
  legacyCandidates?: unknown;
  prfKey?: string;
  credentialId?: string | null;
}): Promise<{
  password: string | null;
  kid: string | null;
  source: string | null;
  attempted: number;
  blob: string | null;
}>;
