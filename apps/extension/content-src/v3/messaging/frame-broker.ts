




























export type FrameMessageHandler<TReq = unknown, TRes = unknown> = (
data: TReq,
meta: {origin: string;source: Window | null;requestId: string;})
=> TRes | Promise<TRes>;

export interface FrameMessageBrokerOptions {




  authKey?: string;

  requestTimeoutMs?: number;

  /** Extra origins allowed to invoke handlers (same-origin is always allowed). */
  allowedOrigins?: string[];
}

const RESPONSE_SUFFIX = "_RESPONSE";

export class FrameMessageBroker {
  private _handlers = new Map<string, FrameMessageHandler>();
  private _pending = new Map<string, (response: unknown) => void>();
  private _abortController: AbortController | null = null;
  /**
   * Windows this broker may answer. A message handler is never reached from a
   * window the broker did not post to (or from its own frame, parent or top):
   * the origin check alone would let any frame of an allowed origin inject
   * requests and receive the responses.
   */
  private _trustedSources = new Set<Window>();
  private _options: Required<FrameMessageBrokerOptions>;

  constructor(options: FrameMessageBrokerOptions = {}) {
    const authKey = options.authKey ?? defaultAuthKey();
    this._options = {
      authKey,
      requestTimeoutMs: options.requestTimeoutMs ?? 5000,
      allowedOrigins: options.allowedOrigins ?? []
    };
  }






  register<TReq = unknown, TRes = unknown>(
  type: string,
  handler: FrameMessageHandler<TReq, TRes>)
  : () => void {
    this._handlers.set(type, handler as FrameMessageHandler);
    this._ensureListener();
    return () => {
      if (this._handlers.get(type) === handler) {
        this._handlers.delete(type);
      }
    };
  }






  /**
   * `targetOrigin` is required and may not be "*": a wildcard would deliver
   * the payload to whichever document currently occupies the window.
   */
  async request<TReq = unknown, TRes = unknown>(
  type: string,
  target: Window,
  payload: TReq,
  targetOrigin: string,
  timeoutMs: number = this._options.requestTimeoutMs)
  : Promise<TRes> {
    if (!targetOrigin || targetOrigin === "*") {
      return Promise.reject(
        new TypeError("FrameMessageBroker.request: an explicit target origin is required")
      );
    }
    return new Promise((resolve, reject) => {
      this._trustedSources.add(target);
      const requestId = randomRequestId();
      const timer = setTimeout(() => {
        this._pending.delete(requestId);
        reject(new Error(`FrameMessageBroker: ${type} timed out`));
      }, timeoutMs);
      this._pending.set(requestId, (response: unknown) => {
        clearTimeout(timer);
        this._pending.delete(requestId);
        resolve(response as TRes);
      });
      try {
        target.postMessage(
          {
            type,
            key: this._options.authKey,
            requestId,
            payload
          },
          targetOrigin
        );
      } catch (e) {
        clearTimeout(timer);
        this._pending.delete(requestId);
        reject(e instanceof Error ? e : new Error(String(e)));
      }
    });
  }





  broadcast<T = unknown>(type: string, payload: T): void {
    if (typeof window === "undefined") return;
    try {
      window.postMessage(
        {
          type,
          key: this._options.authKey,
          payload
        },
        window.location.origin
      );
    } catch {

    }
  }


  dispose(): void {
    if (this._abortController) {
      this._abortController.abort();
      this._abortController = null;
    }
    this._handlers.clear();
    this._pending.clear();
  }


  get types(): string[] {
    return Array.from(this._handlers.keys());
  }

  private _ensureListener(): void {
    if (this._abortController) return;
    if (typeof window === "undefined") return;
    this._abortController = new AbortController();
    window.addEventListener(
      "message",
      (e: MessageEvent) => {
        const data = e.data as {type?: string;key?: string;requestId?: string;payload?: unknown;} | null;
        if (!data || typeof data !== "object") return;
        if (e.origin !== window.location.origin && !this._options.allowedOrigins.includes(e.origin)) return;
        if (!this._isTrustedSource(e.source)) return;
        if (data.key !== this._options.authKey) return;

        if (typeof data.type === "string" && data.type.endsWith(RESPONSE_SUFFIX)) {
          const base = data.type.slice(0, -RESPONSE_SUFFIX.length);

          if (data.requestId && this._pending.has(data.requestId)) {
            const resolve = this._pending.get(data.requestId);
            if (resolve) resolve(data.payload);
          }
          return;
        }

        if (typeof data.type !== "string") return;
        const msgType: string = data.type;
        const handler = this._handlers.get(msgType);
        if (!handler) return;

        try {
          const result = handler(data.payload, {
            origin: e.origin,
            source: e.source as Window | null,
            requestId: data.requestId ?? ""
          });
          if (result instanceof Promise) {
            result.
            then((res) => this._sendResponse(e.source as Window | null, msgType, data.requestId ?? "", res, e.origin)).
            catch((err) => this._sendResponse(e.source as Window | null, msgType, data.requestId ?? "", { error: err?.message ?? String(err) }, e.origin));
          } else {
            this._sendResponse(e.source as Window | null, msgType, data.requestId ?? "", result, e.origin);
          }
        } catch (err) {
          this._sendResponse(
            e.source as Window | null,
            data.type,
            data.requestId ?? "",
            { error: err instanceof Error ? err.message : String(err) },
            e.origin
          );
        }
      },
      { signal: this._abortController.signal }
    );
  }

  /** Same frame, its parent/top, or a window this broker posted a request to. */
  private _isTrustedSource(source: MessageEventSource | null): boolean {
    if (!source) return false;
    const candidate = source as Window;
    if (typeof candidate.postMessage !== "function") return false;
    if (candidate === window) return true;
    if (candidate === window.parent || candidate === window.top) return true;
    return this._trustedSources.has(candidate);
  }

  /**
   * Target origin for a response: the sender origin, but only when it passed
   * the listener check. Never "*", so a payload cannot leak to a document the
   * message did not come from.
   */
  private _responseOrigin(origin: string): string | null {
    if (!origin || origin === "*") return null;
    if (origin === window.location.origin) return origin;
    if (this._options.allowedOrigins.includes(origin)) return origin;
    return null;
  }

  private _sendResponse(
  source: Window | null,
  requestType: string,
  requestId: string,
  payload: unknown,
  origin: string)
  : void {
    if (!source || !this._isTrustedSource(source)) return;
    const targetOrigin = this._responseOrigin(origin);
    if (!targetOrigin) return;
    try {
      source.postMessage(
        {
          type: requestType + RESPONSE_SUFFIX,
          key: this._options.authKey,
          requestId,
          payload
        },
        targetOrigin
      );
    } catch {

    }
  }
}

function defaultAuthKey(): string {
  if (typeof chrome !== "undefined" && chrome?.runtime?.id) {
    return `vk-${chrome.runtime.id}`;
  }
  return "vk-default";
}

function randomRequestId(): string {

  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `req-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}