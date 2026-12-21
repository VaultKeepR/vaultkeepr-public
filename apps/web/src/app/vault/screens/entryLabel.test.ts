import { describe, it, expect } from "vitest";
import { getDisplaySiteName, getEntryTitle } from "./entryLabel";
import type { VaultEntry } from "@vaultkeepr/core";

function makeEntry(partial: Partial<VaultEntry>): VaultEntry {
  return {
    id: "e1",
    username: "user@example.com",
    password: "",
    title: "",
    url: "",
    ...partial
  } as VaultEntry;
}

describe("getDisplaySiteName", () => {
  it("derives a capitalized brand name from the hostname", () => {
    expect(getDisplaySiteName("https://login.coinbase.com/")).toBe("Coinbase");
    expect(getDisplaySiteName("https://www.github.com/login")).toBe("Github");
  });

  it("keeps hosts for IPs and local domains", () => {
    expect(getDisplaySiteName("https://192.168.1.10:8443")).toBe("192.168.1.10");
    expect(getDisplaySiteName("https://nas.home")).toBe("nas.home");
  });

  it("returns empty for blank input", () => {
    expect(getDisplaySiteName("")).toBe("");
    expect(getDisplaySiteName("   ")).toBe("");
  });
});

describe("getEntryTitle", () => {
  it("derives the site name from the url when title is empty (parity with mobile/extension)", () => {
    const entry = makeEntry({
      username: "coinbase.0jj26@passmail.net",
      urls: [{ uri: "https://login.coinbase.com/" }]
    });
    expect(getEntryTitle(entry)).toBe("Coinbase");
  });

  it("returns the stored title first", () => {
    expect(getEntryTitle(makeEntry({ title: "Banque", url: "https://www.credit-agricole.fr" }))).toBe("Banque");
  });

  it("strips the builtin- folder prefix before branching", () => {
    expect(getEntryTitle(makeEntry({ folder: "builtin-notes", username: " note " }))).toBe("note");
  });

  it("falls back to the username for plain credential entries", () => {
    expect(getEntryTitle(makeEntry({}))).toBe("user@example.com");
    expect(getEntryTitle(makeEntry({ username: "", url: "" }))).toBe("");
  });

  it("derives identity names from notes JSON", () => {
    const entry = makeEntry({
      folder: "identites",
      notes: JSON.stringify({ firstName: "Ada", lastName: "Lovelace" }),
      username: "ada"
    });
    expect(getEntryTitle(entry)).toBe("Ada Lovelace");
  });
});
