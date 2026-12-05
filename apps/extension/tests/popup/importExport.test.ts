


import { describe, it, expect, vi, beforeEach } from "vitest";


const mockImportBitwardenJson = vi.fn((..._args: unknown[]) => ({
  entries: [
  { url: "https://example.com", username: "user1", password: "pass1", id: "bw-1" }]

}));
const mockImportCsv = vi.fn((..._args: unknown[]) => ({
  entries: [
  { url: "https://test.com", username: "user2", password: "pass2", id: "csv-1" }]

}));

vi.mock("@vaultkeepr/core", () => ({
  importBitwardenJson: (...args: any[]) => mockImportBitwardenJson(...args),
  importCsv: (...args: any[]) => mockImportCsv(...args),
  generatePassword: vi.fn(() => "mock-pass")
}));

beforeEach(() => {
  vi.clearAllMocks();
});

describe("popup-src/src/lib/importExport.ts", () => {
  it("parseBitwardenToEntries delegates to importBitwardenJson", async () => {
    const { parseBitwardenToEntries } = await import("../../popup-src/src/lib/importExport");
    const result = parseBitwardenToEntries('{"items":[]}');
    expect(mockImportBitwardenJson).toHaveBeenCalledWith('{"items":[]}');
    expect(result).toHaveLength(1);
    expect(result[0].url).toBe("https://example.com");
  });

  it("parseCsvToEntries delegates to importCsv", async () => {
    const { parseCsvToEntries } = await import("../../popup-src/src/lib/importExport");
    const result = parseCsvToEntries("url,username,password\nhttps://test.com,user2,pass2");
    expect(mockImportCsv).toHaveBeenCalled();
    expect(result).toHaveLength(1);
    expect(result[0].username).toBe("user2");
  });

  it("parseOurExportToEntries parses valid JSON with entries", async () => {
    const { parseOurExportToEntries } = await import("../../popup-src/src/lib/importExport");
    const data = {
      entries: [
      { url: "https://a.com", username: "u", password: "p", folder: "identifiants" },
      { url: "https://b.com", username: "u2", password: "p2", notes: "some note", notesMasked: true }]

    };
    const result = parseOurExportToEntries(JSON.stringify(data));
    expect(result).toHaveLength(2);
    expect(result[0].id).toMatch(/^import-/);
    expect(result[0].folder).toBe("identifiants");
    expect(result[0].url).toBe("https://a.com");
    expect(result[1].notesMasked).toBe(true);
  });

  it("parseOurExportToEntries returns empty array for non-array entries", async () => {
    const { parseOurExportToEntries } = await import("../../popup-src/src/lib/importExport");
    expect(parseOurExportToEntries('{"entries": "not-an-array"}')).toEqual([]);
    expect(parseOurExportToEntries('{"noEntries": true}')).toEqual([]);
  });

  it("parseOurExportToEntries handles missing optional fields", async () => {
    const { parseOurExportToEntries } = await import("../../popup-src/src/lib/importExport");
    const data = { entries: [{}] };
    const result = parseOurExportToEntries(JSON.stringify(data));
    expect(result).toHaveLength(1);
    expect(result[0].url).toBe("");
    expect(result[0].username).toBe("");
    expect(result[0].password).toBe("");
    expect(result[0].folder).toBe("identifiants");
  });

  it("parseOurExportToEntries preserves totpSecret", async () => {
    const { parseOurExportToEntries } = await import("../../popup-src/src/lib/importExport");
    const data = {
      entries: [{ url: "https://a.com", totpSecret: "JBSWY3DPEHPK3PXP" }]
    };
    const result = parseOurExportToEntries(JSON.stringify(data));
    expect(result[0].totpSecret).toBe("JBSWY3DPEHPK3PXP");
  });
});