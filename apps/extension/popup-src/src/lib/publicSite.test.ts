import { describe, it, expect, afterEach } from "vitest";
import { getSiteOrigin } from "./publicSite";

afterEach(() => {
  delete (window as unknown as { VAULT_SITE_URL?: string }).VAULT_SITE_URL;
});

describe("getSiteOrigin", () => {
  it("defaults to the public site, not the API-only app host", () => {
    expect(getSiteOrigin()).toBe("https://vaultkeepr.xyz");
  });

  it("uses VAULT_SITE_URL and strips trailing slashes", () => {
    (window as unknown as { VAULT_SITE_URL?: string }).VAULT_SITE_URL = "https://staging.example/";
    expect(getSiteOrigin()).toBe("https://staging.example");
  });
});
