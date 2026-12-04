import { describe, it, expect } from "vitest";
import { apiKeyDaysLeft, apiKeyToEntry } from "./entryBuilders";

const DAY_MS = 24 * 60 * 60 * 1000;

describe("apiKeyToEntry — dedicated API-key category", () => {
  it("stores the label, the key value, the service url and the note", () => {
    const entry = apiKeyToEntry(
      {
        id: "api-1",
        label: "  OpenRouter  ",
        value: "  sk-or-v1-test  ",
        serviceUrl: "  https://openrouter.ai/api/v1  ",
        note: " production key ",
        expiresInDays: null
      },
      1_700_000_000_000
    );

    expect(entry.folder).toBe("api");
    expect(entry.title).toBe("OpenRouter");
    expect(entry.password).toBe("sk-or-v1-test");
    expect(entry.url).toBe("https://openrouter.ai/api/v1");
    expect(entry.notes).toBe("production key");
    // Never a login: no generated username, no card/identity payload.
    expect(entry.username).toBe("");
    expect(entry.passwordMaxAgeDays).toBeUndefined();
    expect(entry.passwordChangedAt).toBeUndefined();
  });

  it("leaves the service url optional", () => {
    const entry = apiKeyToEntry({
      id: "",
      label: "Local API",
      value: "abc",
      serviceUrl: "",
      note: "",
      expiresInDays: null
    });
    expect(entry.url).toBe("");
    expect(entry.notes).toBeUndefined();
  });

  it("maps the optional expiration onto the existing password-age fields", () => {
    const now = 1_700_000_000_000;
    const entry = apiKeyToEntry(
      {
        id: "api-2",
        label: "Stripe",
        value: "sk_live_test",
        serviceUrl: "https://api.stripe.com",
        note: "",
        expiresInDays: 90
      },
      now
    );
    expect(entry.passwordMaxAgeDays).toBe(90);
    expect(entry.passwordChangedAt).toBe(now);
    expect(apiKeyDaysLeft(entry, now)).toBe(90);
    expect(apiKeyDaysLeft(entry, now + 30 * DAY_MS)).toBe(60);
    expect(apiKeyDaysLeft(entry, now + 200 * DAY_MS)).toBe(0);
  });

  it("reports no remaining days when the entry carries no expiration", () => {
    const entry = apiKeyToEntry({
      id: "api-3",
      label: "Untimed",
      value: "abc",
      serviceUrl: "",
      note: "",
      expiresInDays: null
    });
    expect(apiKeyDaysLeft(entry)).toBeNull();
    expect(apiKeyDaysLeft(entry, 0)).toBeNull();
  });
});