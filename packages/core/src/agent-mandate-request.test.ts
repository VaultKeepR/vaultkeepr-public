import { describe, expect, it } from "vitest";
import {
  AGENT_MANDATE_REQUEST_KIND,
  AGENT_MANDATE_REQUEST_MAX_ENTRIES,
  buildAgentMandateRequest,
  defaultMandateUrlPrefixes,
  parseAgentMandateRequest
} from "./agent-mandate-request";

const NOW = 1_800_000_000_000;

function validRequest() {
  return {
    version: 1 as const,
    kind: AGENT_MANDATE_REQUEST_KIND,
    createdAt: NOW,
    ttlDays: 14,
    entries: [
      { entryId: "e1", bin: "gh", argvPrefix: ["api"], urlPrefixes: ["https://api.github.com"] },
      { entryId: "e2", bin: "vaultkeeper-agent-http" }
    ]
  };
}

describe("agent mandate request", () => {
  it("builds a request the phone can parse back", () => {
    const request = buildAgentMandateRequest({
      now: NOW,
      ttlDays: 14,
      entries: [
        { entryId: " e1 ", bin: " gh ", argvPrefix: [" api ", ""], urlPrefixes: ["https://api.github.com"] },
        { entryId: "e2", bin: "vaultkeeper-agent-http", urlPrefixes: [] }
      ]
    });
    expect(request.version).toBe(1);
    expect(request.kind).toBe(AGENT_MANDATE_REQUEST_KIND);
    expect(request.createdAt).toBe(NOW);
    expect(request.ttlDays).toBe(14);
    expect(request.entries).toEqual([
      { entryId: "e1", bin: "gh", argvPrefix: ["api"], urlPrefixes: ["https://api.github.com"] },
      { entryId: "e2", bin: "vaultkeeper-agent-http" }
    ]);
    expect(parseAgentMandateRequest(JSON.parse(JSON.stringify(request)))).toEqual(request);
  });

  it("defaults the lifetime and refuses out-of-range values", () => {
    const request = buildAgentMandateRequest({ entries: [{ entryId: "e1", bin: "gh" }], now: NOW });
    expect(request.ttlDays).toBe(30);
    for (const ttlDays of [0, -1, 1.5, 366]) {
      expect(() =>
        buildAgentMandateRequest({ entries: [{ entryId: "e1", bin: "gh" }], ttlDays })
      ).toThrow(/--ttl-days/);
    }
  });

  it("refuses an empty request, an empty bin and too many entries", () => {
    expect(() => buildAgentMandateRequest({ entries: [] })).toThrow(/au moins une entrée/);
    expect(() =>
      buildAgentMandateRequest({ entries: [{ entryId: "e1", bin: "  " }] })
    ).toThrow(/--bin/);
    const many = Array.from({ length: AGENT_MANDATE_REQUEST_MAX_ENTRIES + 1 }, (_, index) => ({
      entryId: `e${index}`,
      bin: "gh"
    }));
    expect(() => buildAgentMandateRequest({ entries: many })).toThrow(/limité/);
  });

  it("parses a hostile or malformed payload to null instead of throwing", () => {
    const cases: unknown[] = [
      null,
      "not an object",
      {},
      { ...validRequest(), version: 2 },
      { ...validRequest(), kind: "something-else" },
      { ...validRequest(), ttlDays: 0 },
      { ...validRequest(), entries: [] },
      { ...validRequest(), entries: [{ entryId: "", bin: "gh" }] },
      { ...validRequest(), entries: [{ entryId: "e1", bin: "" }] },
      { ...validRequest(), entries: [{ entryId: "e1", bin: "gh", argvPrefix: "api" }] },
      { ...validRequest(), entries: [{ entryId: "e1", bin: "gh", urlPrefixes: [42] }] },
      { ...validRequest(), entries: [{ entryId: "e1", bin: "gh" }, { entryId: "e1", bin: "gh" }] },
      {
        ...validRequest(),
        entries: Array.from({ length: AGENT_MANDATE_REQUEST_MAX_ENTRIES + 1 }, (_, index) => ({
          entryId: `e${index}`,
          bin: "gh"
        }))
      }
    ];
    for (const value of cases) {
      expect(parseAgentMandateRequest(value)).toBeNull();
    }
  });

  it("accepts an old payload without the optional prefix fields", () => {
    const parsed = parseAgentMandateRequest({
      version: 1,
      kind: AGENT_MANDATE_REQUEST_KIND,
      ttlDays: 7,
      entries: [{ entryId: "e1", bin: "gh" }]
    });
    expect(parsed).not.toBeNull();
    expect(parsed?.createdAt).toBe(0);
    expect(parsed?.entries[0]).toEqual({ entryId: "e1", bin: "gh" });
  });

  it("derives the default domains from the service URL, like the mobile screen", () => {
    expect(defaultMandateUrlPrefixes("https://openrouter.ai/api/v1")).toEqual([
      "https://openrouter.ai"
    ]);
    expect(defaultMandateUrlPrefixes("")).toEqual([]);
    expect(defaultMandateUrlPrefixes(undefined)).toEqual([]);
    expect(defaultMandateUrlPrefixes("pas une url")).toEqual([]);
  });
});