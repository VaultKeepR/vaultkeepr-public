import { useState, useEffect } from "react";
import { useVault } from "../context/VaultContext";
import { useLocale } from "../context/LocaleContext";
import { toast } from "sonner";

function isVaultKeeperTab(url: string | undefined): boolean {
  if (!url) return false;
  try {
    const u = new URL(url);
    return u.hostname.includes("vault-keeper") || u.hostname === "localhost" || u.hostname === "127.0.0.1";
  } catch {
    return false;
  }
}

export function SaveBanner() {
  const { entries, addOrUpdateEntry } = useVault();
  const { t } = useLocale();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (typeof chrome === "undefined" || !chrome?.tabs?.query || !chrome?.scripting) {
      setVisible(false);
      return;
    }
    let cancelled = false;
    chrome.tabs.query({ active: true, lastFocusedWindow: true }).then(([tab]) => {
      if (cancelled || !tab?.id || isVaultKeeperTab(tab.url) || tab.url?.startsWith("chrome://") || tab.url?.startsWith("edge://")) {
        setVisible(false);
        return;
      }


      const pageUrl = tab.url || "";
      const pageHost = (() => {
        try {return new URL(pageUrl).hostname.replace(/^www\./, "").toLowerCase();} catch {return "";}
      })();
      const hasExisting = pageHost && entries.some((e) => {
        if (!e.url) return false;
        try {
          const eHost = new URL(e.url.startsWith("http") ? e.url : "https://" + e.url).hostname.replace(/^www\./, "").toLowerCase();
          return eHost === pageHost;
        } catch {return false;}
      });
      if (hasExisting) {
        setVisible(false);
        return;
      }

      chrome.scripting.
      executeScript({
        target: { tabId: tab.id },
        func: () => {

          const NON_LOGIN = ["newsletter", "subscribe", "contact", "feedback", "comment", "support",
          "checkout", "shipping", "billing", "payment", "cart", "search", "filter", "coupon", "promo",
          "cookie", "consent", "chat", "review", "survey", "questionnaire", "newsletter", "donate"];

          function isExcludedForm(form: Element | null): boolean {
            if (!form) return false;
            const attrs = `${(form as HTMLFormElement).action || ""} ${form.className || ""} ${form.id || ""} ${(form as HTMLFormElement).name || ""}`.toLowerCase();
            return NON_LOGIN.some((kw) => attrs.includes(kw));
          }

          function isInExcludedContainer(el: Element): boolean {
            if (el.closest("nav, header, footer, aside, [role='search'], [role='navigation'], [role='banner'], [role='contentinfo']")) return true;
            let parent: Element | null = el;
            for (let i = 0; i < 4 && parent; i++) {
              const cls = `${parent.className || ""} ${parent.id || ""}`.toLowerCase();
              if (["chat", "cookie", "consent", "banner", "newsletter", "widget", "sidebar", "product", "cart"].some((k) => cls.includes(k))) return true;
              parent = parent.parentElement;
            }
            return false;
          }

          const forms = document.querySelectorAll("form");
          for (const form of forms) {
            if (isExcludedForm(form)) continue;
            const inputs = form.querySelectorAll("input");
            let u: HTMLInputElement | null = null,p: HTMLInputElement | null = null;
            for (const i of inputs) {
              const inp = i as HTMLInputElement;
              if (inp.offsetParent === null || inp.disabled) continue;
              if (isInExcludedContainer(inp)) continue;
              const t = (inp.type || "").toLowerCase();
              const n = (inp.name || "").toLowerCase();
              if (t === "password") p = inp;
              if ((t === "email" || t === "text") && (n.includes("user") || n.includes("login") || n.includes("email"))) u = inp;
            }

            if (u && p && u.value.trim() && p.value.trim()) return true;
          }


          const pw = document.querySelector('input[type="password"]') as HTMLInputElement | null;
          if (pw?.offsetParent && pw.value.trim() && !isInExcludedContainer(pw)) {
            return true;
          }
          return false;
        },
        world: "MAIN"
      }).
      then((results) => {
        if (!cancelled) setVisible(results?.[0]?.result === true);
      }).
      catch(() => {
        if (!cancelled) setVisible(false);
      });
    });
    return () => {
      cancelled = true;
    };
  }, [entries]);

  const handleSave = async () => {
    const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    if (!tab?.id || isVaultKeeperTab(tab.url)) return;
    try {
      const results = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: () => {
          const forms = document.querySelectorAll("form");
          for (const form of forms) {
            const inputs = form.querySelectorAll("input");
            let u: HTMLInputElement | null = null,
              p: HTMLInputElement | null = null;
            for (const i of inputs) {
              const inp = i as HTMLInputElement;
              if (inp.offsetParent === null || inp.disabled) continue;
              const t = (inp.type || "").toLowerCase();
              const n = (inp.name || "").toLowerCase();
              if (t === "password") p = inp;
              if ((t === "email" || t === "text") && (n.includes("user") || n.includes("login") || n.includes("email"))) u = inp;
            }
            if (u && p) return { url: location.href, username: u.value, password: p.value };
          }
          const pw = document.querySelector('input[type="password"]') as HTMLInputElement | null;
          if (pw?.offsetParent) {
            const u = document.querySelector('input[type="text"], input[type="email"]') as HTMLInputElement | null;
            return { url: location.href, username: u?.value ?? "", password: pw.value };
          }
          return null;
        },
        world: "MAIN"
      });
      const data = results?.[0]?.result as {url: string;username: string;password: string;} | null;
      if (!data || !data.username && !data.password) {
        toast.error(t("saveBanner.fillFormFirst"));
        return;
      }
      const newEntry = {
        id: "pending-" + Date.now(),
        folder: "identifiants",
        url: data.url,
        username: data.username,
        password: data.password
      };



      const ok = await addOrUpdateEntry(newEntry as import("../types").VaultEntry);
      if (ok) {
        setVisible(false);


        setTimeout(() => window.close(), 1200);
      }
    } catch (e) {
      toast.error(t("common.error") + " : " + (e instanceof Error ? e.message : t("saveBanner.cannotCollect")));
    }
  };

  if (!visible) return null;
  return (
    <div className="save-banner">
      <span>{t("saveBanner.loginFormDetected")}</span>
      <button type="button" className="btn-save" onClick={handleSave}>
        {t("saveBanner.saveCredentials")}
      </button>
    </div>);

}