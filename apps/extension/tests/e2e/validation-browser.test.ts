import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { chromium, type Browser } from "playwright";
import { JSDOM } from "jsdom";
import { captureSnapshotInPage, installReplayGeometry } from "./validation-snapshot.mjs";
import { mouseClick, observeOverlay, waitForTypedOverlay, snapshotFields, mockExtensionAPI } from "./validation-browser.mjs";

let browser: Browser;
beforeAll(async () => { browser = await chromium.launch({ headless: true }); });
afterAll(async () => { if (browser) await browser.close(); });

describe.skipIf(process.env.VK_BROWSER_TESTS !== "1")("oracle souris / observation dans Chromium, contrôles synthétiques", () => {
  it("ne fournit pas simultanément callback et Promise à un caller Chrome callback", async () => {
    const context = await browser.newContext();
    try {
      await mockExtensionAPI(context, [{ id: "synthetic-test", username: "user@test.com" }]);
      const page = await context.newPage();
      await page.goto("data:text/html,<input id=a>");
      const result = await page.evaluate(async () => {
        let callbacks = 0;
        const returned = chrome.runtime.sendMessage({ type: "GET_VAULT_ENTRIES" }, () => { callbacks++; });
        await new Promise(resolve => setTimeout(resolve, 20));
        return { returnedUndefined: returned === undefined, callbacks };
      });
      expect(result).toEqual({ returnedUndefined: true, callbacks: 1 });
    } finally { await context.close(); }
  });
  it("mesure la visibilité avant toute suppression CSS et ne modifie pas la page capturée", async () => {
    const page = await browser.newPage();
    try {
      await page.setContent('<link rel="stylesheet" href="data:text/css,.hidden%7Bdisplay:none%7D"><form><input id="visible" type="password"><input id="hidden" type="password" class="hidden"></form>');
      await page.waitForFunction(() => getComputedStyle(document.getElementById("hidden")!).display === "none");
      const snapshot = await page.evaluate(captureSnapshotInPage);
      expect(snapshot.forms[0].fields.map((field: any) => field.visible)).toEqual([true, false]);
      expect(await page.locator("link[rel=stylesheet]").count()).toBe(1);
      expect(await page.locator("input").count()).toBe(2);
      const replay = new JSDOM(snapshot.html);
      installReplayGeometry(replay.window);
      expect(replay.window.document.getElementById("visible")!.getBoundingClientRect().width).toBeGreaterThan(0);
      expect(replay.window.document.getElementById("hidden")!.getBoundingClientRect().width).toBe(0);
      replay.window.close();
    } finally { await page.close(); }
  });
  it("reçoit un vrai clic souris, pas un événement DOM non fiable", async () => {
    const page = await browser.newPage();
    try {
      await page.setContent('<input id="a"><button id="action">Action</button>');
      await snapshotFields(page, ["#a"]);
      await page.evaluate(() => document.getElementById("action")!.addEventListener("click", event => { (window as any).trusted = event.isTrusted; }));
      expect(await mouseClick(page, "#action", 1000)).toBe(true);
      expect(await page.evaluate(() => (window as any).trusted)).toBe(true);
    } finally { await page.close(); }
  });

  it("refuse une action visible mais couverte par une couche interceptant la souris", async () => {
    const page = await browser.newPage();
    try {
      await page.setContent('<input id="a"><button id="action">Action</button><div style="position:fixed;inset:0;z-index:9999;background:transparent"></div>');
      await snapshotFields(page, ["#a"]);
      await expect(mouseClick(page, "#action", 1000)).rejects.toThrow(/hit|obscured/i);
    } finally { await page.close(); }
  });

  it("un shadow root et un mount vide ne prouvent pas de rendu d'overlay", async () => {
    const page = await browser.newPage();
    try {
      await page.setContent('<input id="a"><div data-vk-isolated-host="1"></div>');
      await page.evaluate(() => { document.querySelector('[data-vk-isolated-host="1"]')!.attachShadow({mode: "open"}).innerHTML = '<div data-vk-mount="1"></div>'; });
      await snapshotFields(page, ["#a"]);
      expect(await observeOverlay(page)).toMatchObject({ visible: false, count: 0, seen: false });
    } finally { await page.close(); }
  });

  it("attend la sortie de l'animation d'entrée avant de déclarer l'overlay visible", async () => {
    const page = await browser.newPage();
    try {
      await page.setContent('<div data-vk-isolated-host="1"></div>');
      await page.evaluate(() => {
        const host = document.querySelector('[data-vk-isolated-host="1"]')!;
        const shadow = host.attachShadow({ mode: "open" });
        const style = document.createElement("style");
        style.textContent = "@keyframes vk-overlay-pop { from { opacity: 0; } to { opacity: 1; } }";
        const dialog = document.createElement("div");
        dialog.setAttribute("role", "dialog");
        dialog.setAttribute("data-vk-login", "");
        dialog.style.cssText = "width:200px;height:100px;animation:vk-overlay-pop 40ms linear 80ms both";
        shadow.append(style, dialog);
      });
      const overlay = await waitForTypedOverlay(page, "login", 2000);
      expect(overlay).toMatchObject({ kind: "login", visible: true, count: 1 });
    } finally { await page.close(); }
  });

  it("observe les champs cachés et conserve leur identité lorsque le DOM est réordonné", async () => {
    const page = await browser.newPage();
    try {
      await page.setContent('<form><input id="csrf" type="hidden" value="token"><input id="a"><select id="s"><option value="">Choose</option><option value="x">X</option></select></form>');
      const initial = await snapshotFields(page, ["#a"]);
      await page.evaluate(() => { const a = document.getElementById("a")!; a.parentElement!.prepend(a); });
      const final = await snapshotFields(page, ["#a"]);
      expect(Object.keys(initial.fields)).toHaveLength(3);
      expect(final.targets).toEqual(initial.targets);
      expect(final.fields).toEqual(initial.fields);
    } finally { await page.close(); }
  });
});
