import { initializeBase64Wasm, wasmInitialized, isWasmInitialized } from "../../packages/sync/node_modules/@automerge/automerge/dist/mjs/low_level.js";

let initPromise = null;

export async function initAutomergeAsync() {
  if (isWasmInitialized()) return;
  if (initPromise) return initPromise;

  initPromise = (async () => {

    const url = typeof chrome !== "undefined" && chrome.runtime?.getURL ?
    chrome.runtime.getURL("automerge_wasm.b64") :
    "automerge_wasm.b64";
    const res = await fetch(url);
    const base64 = await res.text();
    await initializeBase64Wasm(base64);
  })();

  await initPromise;
}

export * from "../../packages/sync/node_modules/@automerge/automerge/dist/mjs/index.js";
export { wasmInitialized, isWasmInitialized };