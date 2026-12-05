

































import { logger } from "@vaultkeepr/logger";
export interface FormManagerOptions {

  throttleMs?: number;

  cancelWindowMs?: number;

  maxDetectionTimeMs?: number;

  detect: () => void | Promise<void>;




  onTelemetry?: (info: {
    durationMs: number;
    totalRuns: number;
    bottleneck: boolean;
  }) => void;






  onBottleneck?: (durationMs: number) => void;
}

interface FormManagerState {
  active: boolean;
  detectionCount: number;
  detectionAt: number;

  idleHandle: number;

  trailingScheduled: boolean;

  totalDurationMs: number;

  bottleneckFired: boolean;
}

const DEFAULT_THROTTLE_MS = 250;
const DEFAULT_CANCEL_WINDOW_MS = 150;
const DEFAULT_MAX_DETECTION_MS = 250;

export class FormManager {
  private _state: FormManagerState = {
    active: true,
    detectionCount: 0,
    detectionAt: 0,
    idleHandle: -1,
    trailingScheduled: false,
    totalDurationMs: 0,
    bottleneckFired: false
  };
  private _lastRunAt = 0;
  private _options: Required<FormManagerOptions>;

  public observer: MutationObserver | null = null;
  constructor(options: FormManagerOptions) {
    this._options = {
      throttleMs: options.throttleMs ?? DEFAULT_THROTTLE_MS,
      cancelWindowMs: options.cancelWindowMs ?? DEFAULT_CANCEL_WINDOW_MS,
      maxDetectionTimeMs: options.maxDetectionTimeMs ?? DEFAULT_MAX_DETECTION_MS,
      detect: options.detect,
      onTelemetry: options.onTelemetry ?? (() => {}),
      onBottleneck: options.onBottleneck ?? (() => {})
    };
  }









  runDetection(): boolean {
    if (!this._state.active) return false;
    if (this._state.bottleneckFired) return false;
    const now = Date.now();
    const sinceLast = now - this._lastRunAt;




    if (this._state.detectionCount > 0 && sinceLast < this._options.cancelWindowMs) {
      this._state.trailingScheduled = true;
      this._scheduleTrailingRun();
      return true;
    }





    if (sinceLast < this._options.throttleMs) {
      this._state.trailingScheduled = true;
      this._scheduleTrailingRun();
      return true;
    }



    this._lastRunAt = now;
    this._state.detectionAt = now;
    this._scheduleIdleRun();
    return true;
  }


  disableDetectionOnBottleneck(): void {
    this._state.active = false;
    this._state.bottleneckFired = true;
    this._cancelIdle();
    if (this.observer) {
      this.observer.disconnect();
      this.observer = null;
    }
  }


  enable(): void {
    this._state.active = true;
    this._state.bottleneckFired = false;
    this._state.detectionCount = 0;
  }


  getState(): Readonly<FormManagerState> {
    return this._state;
  }











  startObserver(root: Element = document.body): MutationObserver {
    if (this.observer) return this.observer;
    if (typeof MutationObserver === "undefined") {
      const FallbackObserver = MutationObserver as unknown as new (callback: MutationCallback) => MutationObserver;
      return new FallbackObserver(() => {});
    }
    this.observer = new MutationObserver((mutations) => {

      const interesting = mutations.some((m) => {
        if (m.type === "childList") return m.addedNodes.length > 0 || m.removedNodes.length > 0;
        if (m.type === "attributes") {


          if (m.attributeName === "type") {
            const t = m.target as HTMLElement;
            return t?.tagName === "INPUT";
          }
          return false;
        }
        return false;
      });
      if (interesting) this.runDetection();
    });
    this.observer.observe(root, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["type", "style", "class", "hidden", "disabled"]
    });
    return this.observer;
  }

  private _cancelIdle(): void {
    if (this._state.idleHandle === -1) return;
    if (typeof cancelIdleCallback !== "undefined") {
      try {
        cancelIdleCallback(this._state.idleHandle);
      } catch {

      }
    }
    this._state.idleHandle = -1;
  }

  private _scheduleIdleRun(): void {
    const run = () => {
      this._state.idleHandle = -1;
      this._executeDetection();
    };
    if (typeof requestIdleCallback === "function") {
      this._state.idleHandle = requestIdleCallback(run, { timeout: 1000 });
    } else {
      this._state.idleHandle = setTimeout(run, 50) as unknown as number;
    }
  }

  private _scheduleTrailingRun(): void {
    if (this._state.idleHandle !== -1) return;
    const delay = Math.max(0, this._options.throttleMs - (Date.now() - this._lastRunAt));
    const run = () => {
      this._state.idleHandle = -1;
      this._state.trailingScheduled = false;
      this._lastRunAt = Date.now();
      this._executeDetection();
    };
    if (typeof requestIdleCallback === "function") {
      this._state.idleHandle = requestIdleCallback(run, { timeout: 1000 });
    } else {
      this._state.idleHandle = setTimeout(run, delay) as unknown as number;
    }
  }

  private async _executeDetection(): Promise<void> {
    if (!this._state.active) return;
    const start = (typeof performance !== "undefined" ? performance : Date).now();
    try {
      await this._options.detect();
    } catch (e) {
      if (typeof console !== "undefined") {
        logger.error("[VaultKeepR] FormManager detect() threw:", e);
      }
    }
    const end = (typeof performance !== "undefined" ? performance : Date).now();
    const duration = end - start;
    this._state.detectionCount += 1;
    this._state.totalDurationMs += duration;
    if (duration > this._options.maxDetectionTimeMs) {
      this.disableDetectionOnBottleneck();
      this._options.onBottleneck(duration);
    }
    this._options.onTelemetry({
      durationMs: duration,
      totalRuns: this._state.detectionCount,
      bottleneck: this._state.bottleneckFired
    });
  }
}




export function createFormManager(options: FormManagerOptions): FormManager {
  return new FormManager(options);
}








let _singleton: FormManager | null = null;







export function setupFormManager(
options: FormManagerOptions)
: FormManager {
  if (_singleton && _singleton["_options"]?.detect === options.detect) {
    return _singleton;
  }
  _singleton = new FormManager(options);
  return _singleton;
}


export function getFormManager(): FormManager | null {
  return _singleton;
}


export function __resetFormManager(): void {
  _singleton?.disableDetectionOnBottleneck();
  _singleton = null;
}