import { slmEngine, getOnnxEngine } from "./slm-engine";

import { logger } from "@vaultkeepr/logger";
import { stripMarkup } from "./lib/html-text";
import type { TosAnalysisResult } from "./tos-types";

type OffscreenPingResponse = { ready?: boolean };
type OffscreenTosAnalysisResponse = {
  success?: boolean;
  error?: string;
  data?: TosAnalysisResult;
};
type OffscreenModelResponse = { modelReady?: boolean };
type OffscreenExtractTextResponse = {
  success?: boolean;
  error?: string;
  text?: string;
};



const OFFSCREEN_OK =
typeof chrome !== "undefined" &&
typeof chrome.offscreen !== "undefined" &&
typeof chrome.offscreen.hasDocument !== "undefined";



// The MV3 service worker has no DOMParser: Readability extraction runs in the
// offscreen document (offscreen.ts). Keep the service worker on the lightweight
// HTML-to-text fallback so it does not bundle Readability twice.
function extractTextWithReadability(html: string, url: string): string {
  void url;
  logger.debug("[SLM] Using tag scanner text extraction in background");
  return stripMarkup(html);
}



const OFFSCREEN_DOCUMENT_PATH = "offscreen.html";


let creating: Promise<void> | null = null;





export async function setupOffscreenDocument() {
  if (!OFFSCREEN_OK) return;


  if (await chrome.offscreen.hasDocument()) {
    return;
  }


  if (creating) {
    await creating;
    return;
  }


  try {
    creating = chrome.offscreen.createDocument({
      url: OFFSCREEN_DOCUMENT_PATH,
      reasons: ["DOM_SCRAPING"],
      justification: "Extraction de texte via Readability et analyse IA des CGU"
    });

    await creating;
  } finally {



    creating = null;
  }




  await waitForOffscreenReady(5000);
}






async function waitForOffscreenReady(timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  const step = 100;
  let lastErr: unknown = null;
  while (Date.now() < deadline) {
    try {
      const res = await new Promise<OffscreenPingResponse | undefined>((resolve, reject) => {
        chrome.runtime.sendMessage(
          { type: "PING_SLM", target: "offscreen" },
          (r) => {
            if (chrome.runtime.lastError) {
              return reject(new Error(chrome.runtime.lastError.message));
            }
            resolve(r);
          }
        );
      });
      if (res && res.ready) return;
    } catch (e) {
      lastErr = e;
    }
    await new Promise((r) => setTimeout(r, step));
  }
  logger.warn("[SLM] offscreen readiness timeout:", lastErr);
}











export async function analyzeTOSWithSLM(tosText: string, lang: string = "en"): Promise<TosAnalysisResult> {

  try {
    const r = await chrome.storage.local.get("vk_tos_analysis_enabled");
    if (r?.vk_tos_analysis_enabled !== true) {
      throw new Error("TOS analysis is disabled in settings");
    }
  } catch (e) {
    if (e instanceof Error && e.message === "TOS analysis is disabled in settings") throw e;

  }

  if (OFFSCREEN_OK) {



    await setupOffscreenDocument();
    await ensureModelInOffscreen();

    const maxRetries = 3;
    let lastError = null;

    for (let i = 0; i < maxRetries; i++) {
      try {
        const response = await new Promise<OffscreenTosAnalysisResponse | undefined>((resolve, reject) => {
          chrome.runtime.sendMessage({
            type: "ANALYZE_TOS",
            target: "offscreen",
            tosText,
            lang
          }, (res) => {
            if (chrome.runtime.lastError) return reject(new Error(chrome.runtime.lastError.message));
            resolve(res);
          });
        });

        if (!response) {
          throw new Error("No response from SLM engine");
        }
        if (!response.success) {
          throw new Error(response.error || "Unknown SLM Error");
        }
        if (!response.data) {
          throw new Error(response.error || "No TOS analysis result returned");
        }
        logger.info(
          `[SLM] analysis mode=${response.data.mode} risk=${response.data.riskScore} ` +
          `flags=${JSON.stringify(response.data.flags)}`
        );
        return response.data;
      } catch (err) {
        lastError = err;
        logger.warn(`[SLM] Attempt ${i + 1} failed:`, err);
        await new Promise((r) => setTimeout(r, 500));
      }
    }

    throw lastError || new Error("Failed after multiple attempts");
  }



  try {
    const onnx = getOnnxEngine();
    if (!onnx) throw new Error("ONNX engine not available in this context");
    await onnx.ensureDownloaded((stage, received, total) => {
      chrome.runtime.sendMessage({
        type: "SLM_PROGRESS",
        progress: stage,
        received,
        total
      }).catch(() => {});
    });
  } catch (e) {
    logger.warn("[SLM] model ensure failed — keyword fallback:", e);
  }
  return await slmEngine.analyzeTOSPipeline(tosText, lang);
}





let offscreenModelEnsured = false;
async function ensureModelInOffscreen(): Promise<boolean> {
  const onnx = getOnnxEngine();
  if (offscreenModelEnsured && onnx && onnx.isReady()) return true;
  try {
    const res = await new Promise<OffscreenModelResponse | undefined>((resolve, reject) => {
      chrome.runtime.sendMessage(
        { type: "ENSURE_TOS_MODEL", target: "offscreen" },
        (r) => {
          if (chrome.runtime.lastError) return reject(new Error(chrome.runtime.lastError.message));
          resolve(r);
        }
      );
    });
    if (res?.modelReady) {
      offscreenModelEnsured = true;
      logger.debug("[SLM] offscreen model ready");
      return true;
    }
    logger.warn("[SLM] offscreen model not ready — keyword fallback");
    return false;
  } catch (e) {
    logger.warn("[SLM] ensureModelInOffscreen failed:", e);
    return false;
  }
}





export async function prepareTosModel(): Promise<{ok: boolean;modelReady: boolean;}> {
  try {
    if (OFFSCREEN_OK) {
      await setupOffscreenDocument();
      const ready = await ensureModelInOffscreen();
      return { ok: ready, modelReady: ready };
    }
    const onnx = getOnnxEngine();
    if (!onnx) {
      logger.warn("[SLM] prepareTosModel: no ONNX engine in background — skipped");
      return { ok: false, modelReady: false };
    }
    await onnx.ensureDownloaded();
    const ready = onnx.isReady();
    return { ok: ready, modelReady: ready };
  } catch (e) {
    logger.warn("[SLM] prepareTosModel failed:", e);
    return { ok: false, modelReady: false };
  }
}






async function extractText(html: string, url: string): Promise<string> {
  if (OFFSCREEN_OK) {

    await setupOffscreenDocument();
    await new Promise((r) => setTimeout(r, 100));

    const response = await new Promise<OffscreenExtractTextResponse | undefined>((resolve, reject) => {
      chrome.runtime.sendMessage({
        type: "EXTRACT_TOS_TEXT",
        target: "offscreen",
        html,
        url
      }, (res) => {
        if (chrome.runtime.lastError) return reject(new Error(chrome.runtime.lastError.message));
        resolve(res);
      });
    });

    if (!response?.success || !response.text) {
      throw new Error(response?.error || "Text extraction failed");
    }

    return response.text;
  }


  return extractTextWithReadability(html, url);
}





















const TOS_BROWSER_UA =
"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";
const TOS_DNR_RULE_ID = 200001;

async function fetchTosPage(url: string, lang: string): Promise<Response> {
  const headers: Record<string, string> = {
    Accept:
    "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
    "Accept-Language": lang === "fr" ? "fr-FR,fr;q=0.9,en;q=0.8" : "en-US,en;q=0.9",
    "Cache-Control": "no-cache"
  };

  let hostname = "";
  try {
    hostname = new URL(url).hostname;
  } catch {
    return fetch(url, { redirect: "follow", headers });
  }

  const dnr = chrome.declarativeNetRequest as
  {
    updateDynamicRules?: (opts: {
      removeRuleIds?: number[];
      addRules?: unknown[];
    }) => Promise<void>;
  } |
  undefined;
  if (!dnr || !hostname || typeof dnr.updateDynamicRules !== "function") {
    return fetch(url, { redirect: "follow", headers });
  }

  const ruleId = TOS_DNR_RULE_ID;
  try {
    await dnr.updateDynamicRules({
      removeRuleIds: [ruleId],
      addRules: [
      {
        id: ruleId,
        priority: 1,
        action: {
          type: "modifyHeaders",
          requestHeaders: [
          { header: "user-agent", operation: "set", value: TOS_BROWSER_UA }]

        },
        condition: {
          requestDomains: [hostname],
          resourceTypes: ["xmlhttprequest"]
        }
      }]

    });
  } catch {

    return fetch(url, { redirect: "follow", headers });
  }

  try {
    return await fetch(url, { redirect: "follow", headers });
  } finally {
    try {
      await dnr.updateDynamicRules({ removeRuleIds: [ruleId], addRules: [] });
    } catch {

    }
  }
}

export async function analyzeTOSUrlWithSLM(url: string, lang: string = "en"): Promise<TosAnalysisResult> {
  const res = await fetchTosPage(url, lang);
  if (!res.ok) throw new Error(`Failed to fetch TOS: ${res.status}`);
  const html = await res.text();

  return await analyzeTOSHtmlWithSLM(html, url, lang);
}

export async function analyzeTOSHtmlWithSLM(
  html: string,
  url: string,
  lang: string = "en"
): Promise<TosAnalysisResult> {
  let text: string;
  try {
    text = await extractText(html, url);
    logger.debug(`[SLM] Readability extracted ${text.length} chars from ${url}`);
  } catch (err) {

    logger.warn("[SLM] Readability extraction failed, using tag scanner fallback:", err);
    text = extractTextWithReadability(html, url);
  }

  return await analyzeTOSWithSLM(text, lang);
}
export async function autoTagWithSLM(
  entries: { id: string; url: string; username: string }[],
  lang: string = "en",
  onProgress?: (done: number, total: number) => void
): Promise<{ tags: Record<string, string[]> }> {
  return await slmEngine.categorizeEntries(entries, lang, onProgress);
}
