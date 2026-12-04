import { describe, it, expect } from "vitest";
import { apiKeyDaysLeft, apiKeyToEntry, isApiEntry } from "./apiKey";
import { migrateEntries } from "./entries";

describe("apiKeyToEntry — shape parity with the mobile builder", () => {
  it("stores the label in title, the key in password and the service URL in url", () => {
    const now = 1_700_000_000_000;
    const entry = apiKeyToEntry(
      {
        id: "e1",
        label: "OpenRouter",
        value: "sk-or-v1-secret",
        serviceUrl: "https://openrouter.ai/api/v1",
        note: "usage perso",
        expiresInDays: 90
      },
      now
    );
    expect(entry).toEqual({
      id: "e1",
      folder: "api",
      title: "OpenRouter",
      url: "https://openrouter.ai/api/v1",
      username: "",
      password: "sk-or-v1-secret",
      notes: "usage perso",
      notesMasked: false,
      passwordMaxAgeDays: 90,
      passwordChangedAt: now
    });
  });

  it("omits the expiry fields when there is no expiry", () => {
    const entry = apiKeyToEntry(
      {
        id: "e2",
        label: "  Stripped  ",
        value: "  sk-secret  ",
        serviceUrl: "  ",
        note: "   ",
        expiresInDays: null
      },
      1_700_000_000_000
    );
    expect(entry.title).toBe("Stripped");
    expect(entry.password).toBe("sk-secret");
    expect(entry.url).toBe("");
    expect(entry.notes).toBeUndefined();
    expect(entry.passwordMaxAgeDays).toBeUndefined();
    expect(entry.passwordChangedAt).toBeUndefined();
  });

  it("ignores a non-positive expiry", () => {
    const entry = apiKeyToEntry(
      {
        id: "e3",
        label: "L",
        value: "V",
        serviceUrl: "",
        note: "",
        expiresInDays: 0
      },
      1_700_000_000_000
    );
    expect(entry.passwordMaxAgeDays).toBeUndefined();
  });
});

describe("apiKeyDaysLeft", () => {
  const now = 1_700_000_000_000;

  it("returns the remaining days", () => {
    const entry = apiKeyToEntry(
      {
        id: "e1",
        label: "L",
        value: "V",
        serviceUrl: "",
        note: "",
        expiresInDays: 10
      },
      now
    );
    expect(apiKeyDaysLeft(entry, now)).toBe(10);
    expect(apiKeyDaysLeft(entry, now + 5 * 24 * 60 * 60 * 1000)).toBe(5);
  });

  it("never goes below zero and returns null without expiry", () => {
    const entry = apiKeyToEntry(
      {
        id: "e1",
        label: "L",
        value: "V",
        serviceUrl: "",
        note: "",
        expiresInDays: 1
      },
      now
    );
    expect(apiKeyDaysLeft(entry, now + 10 * 24 * 60 * 60 * 1000)).toBe(0);
    const noExpiry = apiKeyToEntry(
      {
        id: "e2",
        label: "L",
        value: "V",
        serviceUrl: "",
        note: "",
        expiresInDays: null
      },
      now
    );
    expect(apiKeyDaysLeft(noExpiry, now)).toBeNull();
  });
});

describe("isApiEntry", () => {
  it("detects the api category by folder or by type", () => {
    expect(isApiEntry({ folder: "api" })).toBe(true);
    expect(isApiEntry({ type: "api" })).toBe(true);
    expect(isApiEntry({ folder: "identifiants", type: "api" })).toBe(true);
    expect(isApiEntry({ folder: "identifiants" })).toBe(false);
    expect(isApiEntry({})).toBe(false);
    expect(isApiEntry({ folder: "api", type: "seed" })).toBe(false);
  });
});

describe("entries migration — api folder handling", () => {
  it("keeps an api entry in its own group (never migrated to notes or login)", () => {
    const entry = {
      id: "e1",
      url: "https://openrouter.ai",
      username: "",
      password: "sk-secret",
      folder: "api",
      title: "OpenRouter"
    };
    const [migrated] = migrateEntries([entry]);
    expect(migrated.folder).toBe("api");
    expect(migrated.title).toBe("OpenRouter");
    expect(migrated.password).toBe("sk-secret");
  });

  it("does not treat an api entry as a note even without a service URL", () => {
    const entry = {
      id: "e2",
      url: "",
      username: "",
      password: "sk-secret",
      folder: "api",
      title: "Sans URL"
    };
    const [migrated] = migrateEntries([entry]);
    expect(migrated.folder).toBe("api");
    expect(migrated.notes).toBeUndefined();
  });
});
