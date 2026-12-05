



import { describe, it, expect, beforeEach } from "vitest";
import {
  cleanupStaleVaultKeepRDom,
  __getV1LeftoverIds,
  __getCustomElementRe } from
"./stale-dom-cleanup";

describe("stale-dom-cleanup", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
  });

  it("removes the V1 overlay root", () => {
    const el = document.createElement("div");
    el.id = "vault-keeper-overlay-root";
    document.body.appendChild(el);
    expect(cleanupStaleVaultKeepRDom()).toBe(1);
    expect(document.getElementById("vault-keeper-overlay-root")).toBeNull();
  });

  it("removes all V1 leftover ids", () => {
    const ids = __getV1LeftoverIds();
    for (const id of ids) {
      const el = document.createElement("div");
      el.id = id;
      document.body.appendChild(el);
    }
    const removed = cleanupStaleVaultKeepRDom();
    expect(removed).toBe(ids.length);
    for (const id of ids) {
      expect(document.getElementById(id)).toBeNull();
    }
  });

  it("removes vk-root-* custom elements (any hash)", () => {
    const re = __getCustomElementRe();
    for (const tag of ["vk-root-abc123", "vk-root-xyz789", "vk-control-abc123"]) {
      const el = document.createElement(tag);
      document.body.appendChild(el);
    }
    const removed = cleanupStaleVaultKeepRDom();
    expect(removed).toBe(3);
    for (const tag of ["vk-root-abc123", "vk-root-xyz789", "vk-control-abc123"]) {
      expect(document.querySelector(tag)).toBeNull();
    }
  });

  it("does NOT touch non-VaultKeepR elements", () => {
    const el = document.createElement("div");
    el.id = "some-other-extension-root";
    document.body.appendChild(el);
    const removed = cleanupStaleVaultKeepRDom();
    expect(removed).toBe(0);
    expect(document.getElementById("some-other-extension-root")).toBe(el);
  });

  it("is idempotent", () => {
    const el = document.createElement("div");
    el.id = "vault-keeper-overlay-root";
    document.body.appendChild(el);
    cleanupStaleVaultKeepRDom();
    const removed = cleanupStaleVaultKeepRDom();
    expect(removed).toBe(0);
  });

  it("returns 0 for an empty page", () => {
    expect(cleanupStaleVaultKeepRDom()).toBe(0);
  });

  it("removes V1 leftover classes", () => {
    const el = document.createElement("div");
    el.className = "vk-overlay-card";
    document.body.appendChild(el);
    const removed = cleanupStaleVaultKeepRDom();
    expect(removed).toBe(1);
    expect(document.querySelector(".vk-overlay-card")).toBeNull();
  });
});