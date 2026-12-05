















import { logger } from "@vaultkeepr/logger";

export const TOS_MODEL_BASE = "https://app.vaultkeepr.xyz/models/tos-risk";
const VERSION_FILE = "model_version.json";
const MODEL_FILES = ["config.json", "tokenizer.json", "tokenizer_config.json", "special_tokens_map.json", "model_quantized.onnx", "thresholds.json"];

const DB_NAME = "vault-keepr-tos-model";
const DB_STORE = "files";
const DB_VERSION = 1;


const NOT_CACHED = Symbol("not-cached");

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(DB_STORE)) {
          db.createObjectStore(DB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error("IndexedDB open failed"));
    } catch (e) {
      reject(e);
    }
  });
  return dbPromise;
}

function idbExec<T>(fn: (store: IDBObjectStore) => IDBRequest): Promise<T> {
  return openDb().then(
    (db) =>
    new Promise<T>((resolve, reject) => {
      const tx = db.transaction(DB_STORE, "readwrite");
      const store = tx.objectStore(DB_STORE);
      const req = fn(store);
      req.onsuccess = () => resolve(req.result as T);
      req.onerror = () => reject(req.error || new Error("IndexedDB op failed"));
    })
  );
}

function idbGet(name: string): Promise<ArrayBuffer | undefined> {
  try {
    return idbExec<ArrayBuffer | undefined>((store) => store.get(name));
  } catch {
    return Promise.resolve(undefined);
  }
}

function idbSet(name: string, buffer: ArrayBuffer): Promise<void> {
  try {
    return idbExec<void>((store) => store.put(buffer, name)).then(() => undefined);
  } catch {
    return Promise.resolve();
  }
}







async function cachedFetch(
url: string | URL,
init?: RequestInit)
: Promise<Response> {
  const u = String(url);
  const isModelFile =
  u.startsWith(TOS_MODEL_BASE) || u.startsWith(`${TOS_MODEL_BASE}/`);
  if (isModelFile) {
    const name = u.slice(u.lastIndexOf("/") + 1) || "";
    const cached = await idbGet(name);
    if (cached) {
      logger.debug("[TOS-ONNX] serving cached model file:", name);
      return new Response(cached, {
        status: 200,
        headers: { "Content-Type": "application/octet-stream" }
      });
    }
  }
  const res = await fetch(u, init);
  if (isModelFile && res.ok) {
    try {
      const name = u.slice(u.lastIndexOf("/") + 1) || "";
      const buf = await res.clone().arrayBuffer();
      await idbSet(name, buf);
      logger.debug("[TOS-ONNX] cached model file:", name);
    } catch {

    }
  }
  return res;
}

const PROGRESS_KEY = "vk_tos_model_progress";

function persistProgress(snapshot: Record<string, unknown>): void {
  try {
    if (typeof chrome !== "undefined" && chrome.storage?.local) {
      void chrome.storage.local.set({ [PROGRESS_KEY]: snapshot });
    }
  } catch {

  }
}

async function downloadStreaming(
url: string,
name: string,
onProgress?: (stage: string, received: number, total: number) => void)
: Promise<void> {
  const cached = await idbGet(name);
  if (cached) {
    logger.debug("[TOS-ONNX] serving cached model file:", name);
    onProgress?.(name, cached.byteLength, cached.byteLength);
    return;
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`model download failed: ${name} (${res.status})`);
  const total = Number(res.headers.get("content-length")) || 0;
  if (!res.body) {
    const buf = await res.arrayBuffer();
    await idbSet(name, buf);
    onProgress?.(name, buf.byteLength, buf.byteLength);
    return;
  }
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;
  let lastReport = 0;
  let lastPersist = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      received += value.byteLength;
    }
    const now = Date.now();
    if (onProgress && now - lastReport > 400) {
      lastReport = now;
      onProgress(name, received, total);
    }
    if (now - lastPersist > 1500) {
      lastPersist = now;
      persistProgress({ stage: name, received, total, ts: now });
    }
  }
  const out = new Uint8Array(received);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.byteLength;
  }
  await idbSet(name, out.buffer as ArrayBuffer);
  onProgress?.(name, received, received);
}

const modelFileCache = {
  async match(key: RequestInfo | URL): Promise<Response | undefined> {
    const u = String(key instanceof Request ? key.url : key);
    const name = MODEL_FILES.find((f) => u === f || u.endsWith(`/${f}`) || u.includes(`/${f}`));
    if (!name) return undefined;
    const buf = await idbGet(name);
    if (!buf) return undefined;
    logger.debug("[TOS-ONNX] customCache hit:", name, buf.byteLength);
    return new Response(buf, {
      status: 200,
      headers: { "Content-Type": "application/octet-stream" }
    });
  },
  async put(key: RequestInfo | URL, response: Response): Promise<void> {
    const u = String(key instanceof Request ? key.url : key);
    const name = MODEL_FILES.find((f) => u === f || u.endsWith(`/${f}`) || u.includes(`/${f}`));
    if (!name || !response.ok) return;
    try {
      const buf = await response.clone().arrayBuffer();
      await idbSet(name, buf);
    } catch {

    }
  }
};

export class TosOnnxEngine {
  private classifier: any = null;
  private ready = false;
  private version: string = "";
  private thresholds: Record<string, number> | null = null;

  isReady(): boolean {
    return this.ready;
  }

  getLoadedVersion(): string {
    return this.version;
  }

  async getThresholds(): Promise<Record<string, number> | null> {
    if (this.thresholds) return this.thresholds;
    try {
      const cached = await idbGet("thresholds.json");
      let obj: any = null;
      if (cached) {
        obj = JSON.parse(new TextDecoder().decode(cached));
      } else {
        const res = await cachedFetch(`${TOS_MODEL_BASE}/thresholds.json`);
        if (res.ok) obj = await res.json();
      }
      const t = obj?.thresholds;
      if (t && typeof t === "object") {
        this.thresholds = t as Record<string, number>;
      }
    } catch (e) {
      logger.warn("[TOS-ONNX] thresholds load failed:", e);
    }
    return this.thresholds;
  }




  async ensureDownloaded(onProgress?: (stage: string, received?: number, total?: number) => void): Promise<boolean> {
    if (this.ready) return true;
    try {
      onProgress?.("check");
      persistProgress({ stage: "check", ts: Date.now() });

      let publishedVersion = "";
      try {
        const vres = await cachedFetch(`${TOS_MODEL_BASE}/${VERSION_FILE}`);
        if (vres.ok) {
          const vj = await vres.json().catch(() => null);
          publishedVersion = vj?.version || "";
        }
      } catch {

      }
      if (this.version && publishedVersion && this.version === publishedVersion) {
        this.ready = true;
        persistProgress({ stage: "done", done: true, version: publishedVersion, ts: Date.now() });
        onProgress?.("done");
        return true;
      }
      if (this.version !== publishedVersion) {
        persistProgress({ stage: "check", ts: Date.now() });
      }

      for (const f of MODEL_FILES) {
        onProgress?.(`downloading:${f}`);
        if (f === "model_quantized.onnx") {
          await downloadStreaming(`${TOS_MODEL_BASE}/${f}`, f, (n, r, t) =>
          onProgress?.(`downloading:${n}`, r, t));
        } else {
          const res = await cachedFetch(`${TOS_MODEL_BASE}/${f}`);
          if (!res.ok) throw new Error(`model download failed: ${f} (${res.status})`);
          await res.arrayBuffer();
        }
      }
      this.version = publishedVersion;
      this.ready = true;
      persistProgress({ stage: "done", done: true, version: publishedVersion, ts: Date.now() });
      onProgress?.("done");
      return true;
    } catch (e) {
      logger.warn("[TOS-ONNX] ensureDownloaded failed:", e);
      this.ready = false;
      persistProgress({ stage: "error", error: String(e && (e as Error).message || e), ts: Date.now() });
      onProgress?.("error");
      return false;
    }
  }


  private async ensureClassifier(): Promise<any> {
    if (this.classifier) return this.classifier;
    const { pipeline, env } = await import("@huggingface/transformers");

    env.backends.onnx.wasm!.wasmPaths = "/ort/";
    env.backends.onnx.wasm!.numThreads = 1;
    env.allowLocalModels = false;
    env.allowRemoteModels = true;
    env.remoteHost = "https://app.vaultkeepr.xyz";
    env.remotePathTemplate = "{model}/";
    env.useBrowserCache = false;
    env.useCustomCache = true;
    env.customCache = modelFileCache;
    this.classifier = await pipeline("text-classification", TOS_MODEL_BASE, {
      dtype: "q8",
      device: "wasm"

    } as any);
    return this.classifier;
  }






  async analyzeClauses(
  clauses: string[],
  onProgress?: (stage: string) => void)
  : Promise<Array<Record<string, number>>> {
    if (clauses.length === 0) return [];
    onProgress?.("inference");
    const clf = await this.ensureClassifier();
    const raw = await clf(clauses, { topk: null });
    const list = Array.isArray(raw) ? raw : [raw];



    return list.map((item: any) => {
      const map: Record<string, number> = {};
      if (item == null) return map;
      if (Array.isArray(item)) {
        for (const p of item) {
          if (p && typeof p.label === "string" && typeof p.score === "number") {
            map[p.label] = p.score;
          }
        }

        if (Object.keys(map).length === 0) {
          for (let i = 0; i < item.length; i++) map[String(i)] = Number(item[i]);
        }
      } else if (typeof item === "object") {
        for (const [k, v] of Object.entries(item)) {
          if (typeof v === "number") map[k] = v;else
          if (v && typeof v === "object" && typeof (v as any).score === "number") {
            map[(v as any).label || k] = (v as any).score;
          }
        }
      }
      return map;
    });
  }
}

export const tosOnnxEngine = new TosOnnxEngine();