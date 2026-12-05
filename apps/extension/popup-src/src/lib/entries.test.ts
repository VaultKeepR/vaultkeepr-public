import { describe, it, expect } from "vitest";
import {
  migrateEntries,
  entryToCard,
  cardToEntry,
  entryToIdentity,
  identityToEntry,
  entryToSeed,
  getSiteName,
  getDisplaySiteName,
  getFaviconUrl,
  entryMatchesTab,
  getCurrentPageHost,
  isWebPage } from
"./entries";
import type { VaultEntry, Identity } from "../types";

function makeEntry(overrides: Partial<VaultEntry> = {}): VaultEntry {
  return {
    id: "1",
    url: "https://example.com",
    username: "user",
    password: "pass",
    notes: "",
    folder: "identifiants",
    ...overrides
  };
}

describe("getSiteName", () => {
  it("extracts hostname from full URL", () => {
    expect(getSiteName("https://github.com/login")).toBe("github.com");
  });

  it("strips www prefix", () => {
    expect(getSiteName("https://www.google.com")).toBe("google.com");
  });

  it("handles URL without protocol", () => {
    expect(getSiteName("example.com")).toBe("example.com");
  });

  it("returns 'Sans nom' for empty", () => {
    expect(getSiteName("")).toBe("Sans nom");
  });
});

describe("getDisplaySiteName", () => {
  it("extracts domain name", () => {
    expect(getDisplaySiteName("https://github.com/login")).toBe("Github");
  });

  it("strips www prefix", () => {
    expect(getDisplaySiteName("https://www.google.com")).toBe("Google");
  });

  it("strips generic subdomains (id, auth, app, etc.)", () => {
    expect(getDisplaySiteName("https://id.fnac.com")).toBe("Fnac");
    expect(getDisplaySiteName("https://auth.example.com")).toBe("Example");
    expect(getDisplaySiteName("https://app.stripe.com")).toBe("Stripe");
    expect(getDisplaySiteName("https://secure.login.com")).toBe("Login");
  });

  it("returns IP addresses as-is", () => {
    expect(getDisplaySiteName("https://192.168.1.1")).toBe("192.168.1.1");
  });

  it("returns empty for empty input", () => {
    expect(getDisplaySiteName("")).toBe("");
    expect(getDisplaySiteName("   ")).toBe("");
  });

  it("capitalizes first letter", () => {
    expect(getDisplaySiteName("amazon.fr")).toBe("Amazon");
  });
});

describe("getFaviconUrl", () => {



  it("returns chrome://favicon URL (no third-party IP leak)", () => {
    expect(getFaviconUrl("https://github.com")).toBe(
      "chrome://favicon/?size=32&pageUrl=" + encodeURIComponent("https://github.com/")
    );
  });

  it("returns null for invalid URL", () => {
    expect(getFaviconUrl("")).toBeNull();
  });
});

describe("entryMatchesTab", () => {
  it("matches exact hostname", () => {
    const entry = makeEntry({ url: "https://github.com/login" });
    expect(entryMatchesTab(entry, "https://github.com/dashboard")).toBe(true);
  });

  it("matches with www difference", () => {
    const entry = makeEntry({ url: "https://github.com" });
    expect(entryMatchesTab(entry, "https://www.github.com/x")).toBe(true);
  });

  it("matches subdomain of entry", () => {
    const entry = makeEntry({ url: "https://google.com" });
    expect(entryMatchesTab(entry, "https://mail.google.com")).toBe(true);
  });

  it("matches entry subdomain of page", () => {
    const entry = makeEntry({ url: "https://mail.google.com" });
    expect(entryMatchesTab(entry, "https://google.com")).toBe(true);
  });

  it("matches email username domain", () => {
    const entry = makeEntry({ url: "", username: "user@gmail.com" });
    expect(entryMatchesTab(entry, "https://gmail.com")).toBe(true);
  });

  it("does NOT match different domains", () => {
    const entry = makeEntry({ url: "https://github.com" });
    expect(entryMatchesTab(entry, "https://gitlab.com")).toBe(false);
  });

  it("returns false for empty tab URL", () => {
    const entry = makeEntry({ url: "https://github.com" });
    expect(entryMatchesTab(entry, "")).toBe(false);
  });
});

describe("getCurrentPageHost", () => {
  it("extracts hostname", () => {
    expect(getCurrentPageHost("https://github.com/path")).toBe("github.com");
  });

  it("strips www", () => {
    expect(getCurrentPageHost("https://www.google.com")).toBe("google.com");
  });

  it("returns empty for non-http", () => {
    expect(getCurrentPageHost("ftp://files.com")).toBe("");
  });

  it("returns empty for invalid URL", () => {
    expect(getCurrentPageHost("not-a-url")).toBe("");
  });

  it("returns empty for empty string", () => {
    expect(getCurrentPageHost("")).toBe("");
  });
});

describe("isWebPage", () => {
  it("returns true for http", () => {
    expect(isWebPage("http://example.com")).toBe(true);
  });

  it("returns true for https", () => {
    expect(isWebPage("https://example.com")).toBe(true);
  });

  it("returns false for ftp", () => {
    expect(isWebPage("ftp://files.com")).toBe(false);
  });

  it("returns false for chrome://", () => {
    expect(isWebPage("chrome://settings")).toBe(false);
  });

  it("returns false for empty", () => {
    expect(isWebPage("")).toBe(false);
  });
});

describe("migrateEntries", () => {
  it("returns non-array as-is", () => {
    expect(migrateEntries(null as any)).toBeNull();
  });

  it("skips already categorized entries", () => {
    const entries = [makeEntry({ folder: "cartes" })];
    expect(migrateEntries(entries)[0].folder).toBe("cartes");
  });

  it("skips entries with URL (real credentials)", () => {
    const entries = [makeEntry({ url: "https://example.com" })];
    expect(migrateEntries(entries)[0].folder).toBe("identifiants");
  });

  it("detects identity from JSON notes", () => {
    const entries = [
    makeEntry({
      url: "",
      notes: JSON.stringify({ firstName: "Jean", lastName: "Dupont" })
    })];

    expect(migrateEntries(entries)[0].folder).toBe("identites");
  });

  it("detects card from JSON notes", () => {
    const entries = [
    makeEntry({
      url: "",
      notes: JSON.stringify({ cardNumber: "4111111111111111" })
    })];

    expect(migrateEntries(entries)[0].folder).toBe("cartes");
  });

  it("detects seed phrase in notes", () => {
    const mnemonic =
    "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about";
    const entries = [makeEntry({ url: "", notes: mnemonic })];
    const result = migrateEntries(entries);
    expect(result[0].folder).toBe("seeds");
    expect(result[0].password).toBe(mnemonic);
  });

  it("detects note-only entries (no url, no username, no password, has notes)", () => {
    const entries = [makeEntry({ url: "", username: "", password: "", notes: "Just a note" })];
    expect(migrateEntries(entries)[0].folder).toBe("notes");
  });
});

describe("entryToCard", () => {
  it("returns null for non-card entry", () => {
    expect(entryToCard(makeEntry({ folder: "identifiants" }))).toBeNull();
  });

  it("returns null for null entry", () => {
    expect(entryToCard(null)).toBeNull();
  });

  it("parses card data from notes", () => {
    const entry = makeEntry({
      folder: "cartes",
      password: "4111111111111111",
      notes: JSON.stringify({
        last4: "1111",
        expiry: "12/25",
        cardholderName: "John Doe"
      })
    });
    const card = entryToCard(entry);
    expect(card).not.toBeNull();
    expect(card!.brand).toBe("visa");
    expect(card!.last4).toBe("1111");
    expect(card!.expiry).toBe("12/25");

    expect(card!.cvv).toBe("");
    expect(card!.cardholderName).toBe("John Doe");
  });
});

describe("cardToEntry", () => {
  it("creates entry from card data", () => {
    const entry = cardToEntry(
      {
        fullNumber: "4111111111111111",
        expiry: "12/25",
        cvv: "123",
        cardholderName: "John Doe"
      },
      "card-1"
    );
    expect(entry.id).toBe("card-1");
    expect(entry.folder).toBe("cartes");
    expect(entry.password).toBe("4111111111111111");
    const notes = JSON.parse(entry.notes as string);
    expect(notes.brand).toBe("visa");
    expect(notes.last4).toBe("1111");
    expect(notes.cvv).toBe("123");
  });

  it("round-trips cvv through notes", () => {
    const entry = cardToEntry(
      { fullNumber: "4111111111111111", cvv: "123" },
      "card-cvv"
    );
    const card = entryToCard(entry);
    expect(card).not.toBeNull();
    expect(card!.cvv).toBe("123");
  });

  it("auto-generates display name", () => {
    const entry = cardToEntry({ fullNumber: "4111111111111111" }, "card-2");
    expect(entry.username).toContain("Visa");
    expect(entry.username).toContain("1111");
  });

  it("uses custom cardTitle if provided", () => {
    const entry = cardToEntry(
      { fullNumber: "4111111111111111", cardTitle: "My Visa" },
      "card-3"
    );
    expect(entry.username).toBe("My Visa");
  });
});

describe("identityToEntry / entryToIdentity roundtrip", () => {
  it("roundtrips correctly", () => {
    const identity: Identity = {
      id: "id-1",
      firstName: "Jean",
      lastName: "Dupont",
      civility: "M.",
      email: "jean@example.com",
      phone: "0600000000",
      birthDate: "15/06/1990",
      address: "1 rue de Paris",
      postalCode: "75001",
      city: "Paris",
      country: "France"
    };
    const entry = identityToEntry(identity);
    expect(entry.folder).toBe("identites");
    expect(entry.username).toBe("Jean Dupont");

    const recovered = entryToIdentity(entry);
    expect(recovered).not.toBeNull();
    expect(recovered!.firstName).toBe("Jean");
    expect(recovered!.lastName).toBe("Dupont");
    expect(recovered!.email).toBe("jean@example.com");
  });
});

describe("entryToSeed", () => {
  it("returns null for non-seed entry", () => {
    expect(entryToSeed(makeEntry({ folder: "identifiants" }))).toBeNull();
  });

  it("parses seed data from notes", () => {
    const entry = makeEntry({
      folder: "seeds",
      notes: JSON.stringify({ walletName: "MetaMask", appPassword: "secret" })
    });
    const seed = entryToSeed(entry);
    expect(seed).not.toBeNull();
    expect(seed!.walletName).toBe("MetaMask");
    expect(seed!.appPassword).toBe("secret");
  });
});