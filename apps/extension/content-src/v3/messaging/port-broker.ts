

















import { logger } from "@vaultkeepr/logger";
export type PortMessageHandler = (message: unknown) => void;
export type PortDisconnectHandler = () => void;

export interface PortBrokerOptions {

  name?: string;




  reconnectDelayMs?: number;



  onMessage?: PortMessageHandler;




  onDisconnect?: PortDisconnectHandler;



  autoConnect?: boolean;
}

export class PortBroker {
  private _port: chrome.runtime.Port | null = null;
  private _restartTimer: ReturnType<typeof setTimeout> | null = null;
  private _options: Required<Omit<PortBrokerOptions, "onMessage" | "onDisconnect">> & {
    onMessage: PortMessageHandler | null;
    onDisconnect: PortDisconnectHandler | null;
  };
  private _disposed = false;

  constructor(options: PortBrokerOptions = {}) {
    this._options = {
      name: options.name ?? "vk-content-port",
      reconnectDelayMs: options.reconnectDelayMs ?? 350,
      onMessage: options.onMessage ?? null,
      onDisconnect: options.onDisconnect ?? null,
      autoConnect: options.autoConnect ?? true
    };
    if (this._options.autoConnect) this.connect();
  }


  connect(): void {
    if (this._disposed) return;
    if (this._port) return;
    if (typeof chrome === "undefined" || !chrome.runtime?.connect) return;
    try {
      this._port = chrome.runtime.connect({ name: this._options.name });
    } catch (e) {


      this._scheduleReconnect();
      return;
    }
    this._port.onMessage.addListener((msg: unknown) => {
      try {
        this._options.onMessage?.(msg);
      } catch (err) {
        if (typeof console !== "undefined") {
          logger.error("[VaultKeepR] PortBroker onMessage threw:", err);
        }
      }
    });
    this._port.onDisconnect.addListener(() => {

      const errMsg = (() => {
        try {
          return chrome.runtime.lastError?.message;
        } catch {
          return null;
        }
      })();
      this._port = null;
      try {
        this._options.onDisconnect?.();
      } catch (err) {
        if (typeof console !== "undefined") {
          logger.error("[VaultKeepR] PortBroker onDisconnect threw:", err);
        }
      }
      if (errMsg && typeof console !== "undefined") {
        logger.debug("[VaultKeepR] Port disconnected:", errMsg);
      }
      this._scheduleReconnect();
    });
  }






  send(message: unknown): boolean {
    if (this._disposed) return false;
    if (!this._port) {
      this.connect();
      if (!this._port) return false;
    }
    try {
      this._port.postMessage(message);
      return true;
    } catch (e) {

      this._port = null;
      this.connect();
      const retry = this._port as chrome.runtime.Port | null;
      if (retry) {
        try {
          retry.postMessage(message);
          return true;
        } catch {
          return false;
        }
      }
      return false;
    }
  }


  dispose(): void {
    this._disposed = true;
    if (this._restartTimer != null) {
      clearTimeout(this._restartTimer);
      this._restartTimer = null;
    }
    if (this._port) {
      try {
        this._port.disconnect();
      } catch {

      }
      this._port = null;
    }
  }


  isConnected(): boolean {
    return this._port != null;
  }

  private _scheduleReconnect(): void {
    if (this._disposed) return;
    if (this._restartTimer != null) return;
    this._restartTimer = setTimeout(() => {
      this._restartTimer = null;
      if (!this._disposed) this.connect();
    }, this._options.reconnectDelayMs);
  }
}


let _singleton: PortBroker | null = null;

export function getOrCreatePortBroker(options?: PortBrokerOptions): PortBroker {
  if (_singleton) return _singleton;
  _singleton = new PortBroker(options);
  return _singleton;
}

export function disposePortBroker(): void {
  if (_singleton) {
    _singleton.dispose();
    _singleton = null;
  }
}