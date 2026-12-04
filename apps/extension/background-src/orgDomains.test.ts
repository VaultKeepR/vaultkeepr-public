import { describe, it, expect } from "vitest";
import { isDomainWhitelisted, mergeOrgEntries } from "./orgDomains";

describe("isDomainWhitelisted", () => {
  it("matches exact domain", () => {
    expect(isDomainWhitelisted("https://acme.com/login", ["acme.com"])).toBe(true);
  });

  it("matches subdomain", () => {
    expect(isDomainWhitelisted("https://app.acme.com/login", ["acme.com"])).toBe(true);
    expect(isDomainWhitelisted("https://sub.app.acme.com/x", ["acme.com"])).toBe(true);
  });

  it("strips www from both page and whitelist", () => {
    expect(isDomainWhitelisted("https://www.acme.com/", ["www.acme.com"])).toBe(true);
    expect(isDomainWhitelisted("https://www.acme.com/", ["acme.com"])).toBe(true);
  });

  it("is case-insensitive", () => {
    expect(isDomainWhitelisted("https://APP.Acme.com/", ["acme.com"])).toBe(true);
    expect(isDomainWhitelisted("https://app.acme.com/", ["ACME.COM"])).toBe(true);
  });

  it("does not match unrelated domain", () => {
    expect(isDomainWhitelisted("https://random.com/", ["acme.com"])).toBe(false);
    expect(isDomainWhitelisted("https://notacme.com/", ["acme.com"])).toBe(false);
    expect(isDomainWhitelisted("https://evilacme.com/", ["acme.com"])).toBe(false);
  });

  it("returns false for empty/missing inputs", () => {
    expect(isDomainWhitelisted("https://acme.com/", [])).toBe(false);
    expect(isDomainWhitelisted("", ["acme.com"])).toBe(false);
    expect(isDomainWhitelisted("https://acme.com/", [])).toBe(false);
  });

  it("returns false for invalid url", () => {
    expect(isDomainWhitelisted("not-a-url", ["acme.com"])).toBe(false);
  });
});

describe("mergeOrgEntries", () => {
  const personal = [{ id: "p1", url: "https://random.com", username: "me" }];
  const org = [
  { id: "o1", url: "https://app.acme.com", username: "pro" },
  { id: "o2", url: "https://app.acme.com", username: "pro2" }];

  const orgDomains = ["acme.com"];

  it("merges org entries on whitelisted domain", () => {
    const merged = mergeOrgEntries({
      personal,
      org,
      pageUrl: "https://app.acme.com/login",
      orgDomains
    });
    expect(merged).toHaveLength(3);
    expect(merged.map((e) => e.id)).toEqual(["p1", "o1", "o2"]);
  });

  it("excludes org entries on non-whitelisted domain", () => {
    const merged = mergeOrgEntries({
      personal,
      org,
      pageUrl: "https://random.com/login",
      orgDomains
    });
    expect(merged).toHaveLength(1);
    expect(merged[0].id).toBe("p1");
  });

  it("excludes org entries when pageUrl is missing (secure default)", () => {
    const merged = mergeOrgEntries({ personal, org, pageUrl: undefined, orgDomains });
    expect(merged).toHaveLength(1);
    expect(merged[0].id).toBe("p1");
  });

  it("excludes org entries when orgDomains is empty", () => {
    const merged = mergeOrgEntries({
      personal,
      org,
      pageUrl: "https://app.acme.com/login",
      orgDomains: []
    });
    expect(merged).toHaveLength(1);
  });

  it("returns personal only when no org entries", () => {
    const merged = mergeOrgEntries({
      personal,
      org: [],
      pageUrl: "https://app.acme.com/login",
      orgDomains
    });
    expect(merged).toHaveLength(1);
    expect(merged[0].id).toBe("p1");
  });

  it("returns org only when personal empty and domain whitelisted", () => {
    const merged = mergeOrgEntries({
      personal: [],
      org,
      pageUrl: "https://app.acme.com/login",
      orgDomains
    });
    expect(merged).toHaveLength(2);
  });

  it("handles undefined inputs gracefully", () => {
    expect(mergeOrgEntries({} as Parameters<typeof mergeOrgEntries>[0])).toEqual([]);
    expect(
      mergeOrgEntries({ personal: undefined, org: undefined, pageUrl: "x", orgDomains: [] })
    ).toEqual([]);
  });
});