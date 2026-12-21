import { describe, it, expect } from "vitest";
import {
  resolveProduct,
  resolveAppleProduct,
  resolveAndroidProduct,
  listKnownProductIds } from
"./productIdMap";

describe("productIdMap — Apple", () => {
  it("résout un productId Apple connu", () => {
    expect(resolveAppleProduct("com.vaultkeeper.app.premium.yearly")).toEqual({
      tier: "premium",
      billing: "year",
      platform: "ios"
    });
    expect(resolveAppleProduct("com.vaultkeeper.app.ultimate.monthly")).toEqual({
      tier: "ultimate",
      billing: "month",
      platform: "ios"
    });
  });

  it("rejette les productIds Apple inconnus (anti-includes attack)", () => {
    expect(resolveAppleProduct("com.attacker.fake.ultimate.yearly")).toBeNull();
    expect(resolveAppleProduct("ultimate.yearly")).toBeNull();
    expect(resolveAppleProduct("com.vaultkeeper.app.ultimate.lifetime")).toBeNull();
    expect(resolveAppleProduct("")).toBeNull();
  });

  it("tolère les espaces autour", () => {
    expect(resolveAppleProduct(" com.vaultkeeper.app.pro.yearly ")).toEqual({
      tier: "cloud_pro",
      billing: "year",
      platform: "ios"
    });
  });
});

describe("productIdMap — Android", () => {
  it("résout un couple (productId, basePlanId) connu", () => {
    expect(resolveAndroidProduct("premium", "p1-monthly")).toEqual({
      tier: "premium",
      billing: "month",
      platform: "android"
    });
    expect(resolveAndroidProduct("ultimate", "p2-ultimate")).toEqual({
      tier: "ultimate",
      billing: "year",
      platform: "android"
    });
    expect(resolveAndroidProduct("pro", "p2-yearly")).toEqual({
      tier: "cloud_pro",
      billing: "year",
      platform: "android"
    });
  });

  it("rejette si basePlanId manquant", () => {
    expect(resolveAndroidProduct("ultimate", "")).toBeNull();
    expect(resolveAndroidProduct("ultimate", null)).toBeNull();
    expect(resolveAndroidProduct("ultimate", undefined)).toBeNull();
  });

  it("rejette les combinaisons inconnues (anti-tier escalation)", () => {

    expect(resolveAndroidProduct("premium", "p2-ultimate")).toBeNull();

    expect(resolveAndroidProduct("ultimate", "p9-lifetime")).toBeNull();

    expect(resolveAndroidProduct("free_trial", "p1-yearly")).toBeNull();
  });
});

describe("productIdMap — resolveProduct (générique)", () => {
  it("préfère Apple si match", () => {
    const r = resolveProduct("com.vaultkeeper.app.premium.monthly");
    expect(r?.platform).toBe("ios");
  });

  it("tombe sur Android si basePlanId fourni", () => {
    const r = resolveProduct("premium", "p1-yearly");
    expect(r?.platform).toBe("android");
    expect(r?.billing).toBe("year");
  });

  it("retourne null sans basePlanId pour un productId Android seul", () => {
    expect(resolveProduct("ultimate")).toBeNull();
  });
});

describe("productIdMap — inventaire", () => {
  it("expose exactement 12 entrées (6 Apple + 6 Android)", () => {
    expect(listKnownProductIds()).toHaveLength(12);
  });
});