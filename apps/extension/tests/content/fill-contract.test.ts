import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { setupDOM } from "../helpers/dom-mock";
import { getJustFilledResetTimer, setActiveLoginAnchor, setJustFilledFromOverlay } from "../../content-src/utils";

const credentials = { username: "audit-user", password: "SYNTHETIC_FILL_VALUE", entryUrl: "https://example.com/login" };
const simple = `<form id="a"><input id="a-user" name="username" autocomplete="username"><input id="a-password" name="password" type="password" autocomplete="current-password"></form>`;
const second = `<form id="b"><input id="b-user" name="username" autocomplete="username"><input id="b-password" name="password" type="password" autocomplete="current-password"></form>`;

function mount(body = simple) {
  setupDOM(`<html><body>${body}</body></html>`, "https://example.com/login");
  for (const [index, el] of Array.from(document.querySelectorAll<HTMLInputElement>("input")).entries()) {
    const top = 40 + index * 40;
    Object.defineProperty(el, "offsetWidth", { configurable: true, value: 200 });
    Object.defineProperty(el, "offsetHeight", { configurable: true, value: 30 });
    Object.defineProperty(el, "getBoundingClientRect", { configurable: true, value: () => ({ width: 200, height: 30, top, bottom: top + 30, left: 20, right: 220, x: 20, y: top, toJSON() {} }) });
  }
}
const field = (id: string) => document.getElementById(id) as HTMLInputElement;
const values = () => Object.fromEntries(Array.from(document.querySelectorAll<HTMLInputElement>("input")).map(el => [el.id, el.value]));

beforeEach(() => {
  mount();
  setActiveLoginAnchor(null);
  setJustFilledFromOverlay(false);
});
afterEach(async () => {
  await new Promise(resolve => setTimeout(resolve, 50));
  const timer = getJustFilledResetTimer();
  if (timer) clearTimeout(timer);
  setActiveLoginAnchor(null);
  setJustFilledFromOverlay(false);
});

describe("credential fill contracts", () => {
  it("fills a plain login completely as a positive control", async () => {
    const { fillForm } = await import("../../content-src/fill-handler");
    setActiveLoginAnchor(field("a-user"));
    expect(await fillForm(credentials)).toBe(true);
    expect(values()).toEqual({ "a-user": credentials.username, "a-password": credentials.password });
  });

  it("does not touch a second form when the active pair belongs to the first", async () => {
    mount(simple + second);
    const { fillForm } = await import("../../content-src/fill-handler");
    setActiveLoginAnchor(field("a-password"));
    expect(await fillForm(credentials)).toBe(true);
    expect(values()).toEqual({ "a-user": credentials.username, "a-password": credentials.password, "b-user": "", "b-password": "" });
  });

  it("fills every password of a form-less change-password flow instead of only the anchored pair", async () => {
    mount(`<div id="flow">
      <input id="f-user" name="username" autocomplete="username">
      <input id="f-old" name="old" type="password" autocomplete="current-password" aria-label="Current password">
      <input id="f-next" name="new" type="password" autocomplete="new-password" aria-label="New password">
      <input id="f-confirm" name="confirm" type="password" autocomplete="new-password" aria-label="Confirm password">
    </div>`);
    const { fillForm } = await import("../../content-src/fill-handler");
    expect(await fillForm({
      username: credentials.username,
      oldPassword: "OLD-SYNTHETIC",
      newPassword: "NEW-SYNTHETIC",
      entryUrl: credentials.entryUrl,
      anchor: field("f-old")
    })).toBe(true);
    expect(values()).toEqual({
      "f-user": credentials.username,
      "f-old": "OLD-SYNTHETIC",
      "f-next": "NEW-SYNTHETIC",
      "f-confirm": "NEW-SYNTHETIC"
    });
  });

  it("fills a password associated by the form attribute even when it sits outside the form element", async () => {
    mount(`<form id="login"><input id="w-user" name="username" autocomplete="username"></form>
    <input id="w-password" name="password" type="password" autocomplete="current-password" form="login">`);
    const { fillForm } = await import("../../content-src/fill-handler");
    setActiveLoginAnchor(field("w-user"));
    expect(await fillForm(credentials)).toBe(true);
    expect(values()).toEqual({ "w-user": credentials.username, "w-password": credentials.password });
  });

  it("uses the caller's captured anchor rather than a later global focus", async () => {
    mount(simple + second);
    const { fillForm } = await import("../../content-src/fill-handler");
    setActiveLoginAnchor(field("b-password"));
    expect(await fillForm({ ...credentials, anchor: field("a-password") })).toBe(true);
    expect(field("a-password").value).toBe(credentials.password);
    expect(field("b-user").value).toBe("");
    expect(field("b-password").value).toBe("");
  });

  it("does not retarget a detached captured anchor to another form", async () => {
    mount(simple + second);
    const { fillForm } = await import("../../content-src/fill-handler");
    const anchor = field("a-password");
    document.getElementById("a")!.remove();
    expect(await fillForm({ ...credentials, anchor })).toBe(false);
    expect(field("b-password").value).toBe("");
  });

  it("reports partial fill failure instead of treating one filled field as success", async () => {
    const { fillForm } = await import("../../content-src/fill-handler");
    const completed: unknown[] = [];
    window.addEventListener("vk-fill-complete", e => completed.push((e as CustomEvent).detail));
    field("a-password").addEventListener("beforeinput", e => e.preventDefault());
    expect(await fillForm({ ...credentials, fillOptions: { prefer: "setter" } })).toBe(false);
    expect(field("a-user").value).toBe(credentials.username);
    expect(field("a-password").value).toBe("");
    expect(completed).toEqual([]);
  });

  it("does not emit a successful completion event when all target fields fail", async () => {
    const { fillForm } = await import("../../content-src/fill-handler");
    const completed: unknown[] = [];
    window.addEventListener("vk-fill-complete", e => completed.push((e as CustomEvent).detail));
    for (const input of document.querySelectorAll("input")) input.addEventListener("beforeinput", e => e.preventDefault());
    expect(await fillForm({ ...credentials, fillOptions: { prefer: "setter" } })).toBe(false);
    expect(completed).toEqual([]);
  });

  it("resolves only after all delayed fills are verified", async () => {
    const { fillForm } = await import("../../content-src/fill-handler");
    const passwordAtCompletion: string[] = [];
    window.addEventListener("vk-fill-complete", () => passwordAtCompletion.push(field("a-password").value));
    expect(await fillForm({ ...credentials, fillOptions: { delayMs: 20 } })).toBe(true);
    expect(field("a-password").value).toBe(credentials.password);
    expect(passwordAtCompletion).toEqual([credentials.password]);
  });

  it("does not fill an opted-out form even through an explicit anchor", async () => {
    document.getElementById("a")!.setAttribute("data-vaultkeepr-ignore", "true");
    const { fillForm } = await import("../../content-src/fill-handler");
    expect(await fillForm({ ...credentials, anchor: field("a-password") })).toBe(false);
    expect(values()).toEqual({ "a-user": "", "a-password": "" });
  });

  it("does not fill fields outside an explicit field allowlist", async () => {
    const { fillForm } = await import("../../content-src/fill-handler");
    expect(await fillForm({ ...credentials, fields: [] })).toBe(false);
    expect(values()).toEqual({ "a-user": "", "a-password": "" });
  });

  it("routes change-password by the DOM attribute when autocomplete getters are empty", async () => {
    mount('<form id="a"><input id="new" type="password" autocomplete="new-password"><input id="current" type="password" autocomplete="current-password"></form>');
    for (const el of document.querySelectorAll("input")) Object.defineProperty(el, "autocomplete", { configurable: true, get: () => "" });
    const { fillForm } = await import("../../content-src/fill-handler");
    expect(await fillForm({ username: "", oldPassword: "SYNTHETIC_OLD", newPassword: "SYNTHETIC_NEW", entryUrl: credentials.entryUrl })).toBe(true);
    expect(field("current").value).toBe("SYNTHETIC_OLD");
    expect(field("new").value).toBe("SYNTHETIC_NEW");
  });

  it("does not bypass origin verification through the oldPassword option", async () => {
    const { fillForm } = await import("../../content-src/fill-handler");
    expect(await fillForm({ username: credentials.username, oldPassword: credentials.password })).toBe(false);
    expect(values()).toEqual({ "a-user": "", "a-password": "" });
  });

  it("rejects a non-http credential origin instead of falling through", async () => {
    const { fillForm } = await import("../../content-src/fill-handler");
    expect(await fillForm({ ...credentials, entryUrl: "javascript:void(0)" })).toBe(false);
    expect(values()).toEqual({ "a-user": "", "a-password": "" });
  });
});
