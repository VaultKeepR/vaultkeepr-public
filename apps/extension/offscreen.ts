import { slmEngine } from "./slm-engine";
import { tosOnnxEngine } from "./slm-onnx";

(globalThis as any).__VK_TOS_ONNX__ = tosOnnxEngine;



import { Readability } from "@mozilla/readability";

import { logger } from "@vaultkeepr/logger";
import { readableArticleText } from "./lib/tos-text";













slmEngine.init((progress) => {
  chrome.runtime.sendMessage({
    type: "SLM_PROGRESS",
    progress: progress.text
  });
}).catch(console.error);






async function ensureTosModel(): Promise<{ok: boolean;modelReady: boolean;}> {
  try {
    await tosOnnxEngine.ensureDownloaded((stage, received, total) => {
      chrome.runtime.sendMessage({
        type: "SLM_PROGRESS",
        progress: stage,
        received,
        total
      }).catch(() => {});
    });
    return { ok: true, modelReady: tosOnnxEngine.isReady() };
  } catch (e) {
    logger.warn("[Offscreen] model ensure failed:", e);
    return { ok: false, modelReady: false };
  }
}





function extractTextWithReadability(html: string, url: string): string {
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, "text/html");


    const base = doc.createElement("base");
    base.href = url;
    doc.head.prepend(base);

    const reader = new Readability(doc, {
      charThreshold: 100
    });
    const article = reader.parse();

    if (article?.content) {
      return readableArticleText(article.content);
    }
  } catch (e) {
    logger.warn("[Offscreen] Readability extraction failed, falling back to regex:", e);
  }


  return html.
  replace(/<script[^>]*>[\s\S]*?<\/script>/gi, "").
  replace(/<style[^>]*>[\s\S]*?<\/style>/gi, "").
  replace(/<nav[^>]*>[\s\S]*?<\/nav>/gi, "").
  replace(/<header[^>]*>[\s\S]*?<\/header>/gi, "").
  replace(/<footer[^>]*>[\s\S]*?<\/footer>/gi, "").
  replace(/<[^>]+>/g, " ").
  replace(/\s+/g, " ").
  trim();
}


chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.target !== "offscreen") return false;



  if (message.type === "PING_SLM") {
    sendResponse({ success: true, ready: true, modelReady: tosOnnxEngine.isReady() });
    return false;
  }

  if (message.type === "ENSURE_TOS_MODEL") {
    ensureTosModel().then((r) => sendResponse(r));
    return true;
  }

  if (message.type === "ANALYZE_TOS") {
    const run = async () => {
      if (!tosOnnxEngine.isReady()) {
        await ensureTosModel();
      }
      return slmEngine.analyzeTOSPipeline(
        message.tosText || "",
        message.lang || "en",
        (stage) =>
        chrome.runtime.sendMessage({
          type: "SLM_PROGRESS",
          progress: stage
        }).catch(() => {})
      );
    };
    run().
    then((result) => sendResponse({ success: true, data: result, mode: result.mode })).
    catch((error) => sendResponse({ success: false, error: error.message }));
    return true;
  }

  if (message.type === "EXTRACT_TOS_TEXT") {
    try {
      const cleanText = extractTextWithReadability(message.html, message.url);
      sendResponse({ success: true, text: cleanText });
    } catch (error: any) {
      sendResponse({ success: false, error: error?.message || "Extraction failed" });
    }
    return true;
  }
});