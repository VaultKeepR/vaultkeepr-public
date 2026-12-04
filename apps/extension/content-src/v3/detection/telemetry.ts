























export interface DetectionStats {

  pairsDetected: {
    login: number;
    signup: number;
    changePassword: number;
    checkout: number;
    identity: number;
    unknown: number;
  };

  overlaysOpened: {
    login: number;
    signup: number;
    changePassword: number;
    card: number;
    identity: number;
    totp: number;
    savePrompt: number;
  };





  overlaysSuppressed: Record<string, number>;






  overlaysOpenedWithDoubt: Record<string, number>;

  submissionsObserved: number;

  savesPrompted: number;
  savesAccepted: number;
  savesRejected: number;

  fathomPredictions: number;

  confidenceDistribution: {
    high: number;
    medium: number;
    low: number;
  };

  page: {

    hostnameHash: string;
    url: string;
    startedAt: number;
  };

  cardContextDetected: number;
  totpFieldsDetected: number;
  honeypotsDetected: number;
  iframesPicked: number;
  iframesSkippedBlacklist: number;

  activeFormSwaps: number;
  activePairSwaps: number;

  fillAttempts: {setter: number;masked: number;paste: number;execCommand: number;};
  fillSuccesses: {setter: number;masked: number;paste: number;execCommand: number;};

  fillMismatches: Record<string, number>;
}

function emptyStats(): DetectionStats {
  return {
    pairsDetected: { login: 0, signup: 0, changePassword: 0, checkout: 0, identity: 0, unknown: 0 },
    overlaysOpened: { login: 0, signup: 0, changePassword: 0, card: 0, identity: 0, totp: 0, savePrompt: 0 },
    overlaysSuppressed: {},
    overlaysOpenedWithDoubt: {},
    submissionsObserved: 0,
    savesPrompted: 0,
    savesAccepted: 0,
    savesRejected: 0,
    fathomPredictions: 0,
    confidenceDistribution: { high: 0, medium: 0, low: 0 },
    page: { hostnameHash: "", url: "", startedAt: 0 },
    cardContextDetected: 0,
    totpFieldsDetected: 0,
    honeypotsDetected: 0,
    iframesPicked: 0,
    iframesSkippedBlacklist: 0,
    activeFormSwaps: 0,
    activePairSwaps: 0,
    fillAttempts: { setter: 0, masked: 0, paste: 0, execCommand: 0 },
    fillSuccesses: { setter: 0, masked: 0, paste: 0, execCommand: 0 },
    fillMismatches: {}
  };
}

let _stats: DetectionStats = emptyStats();
let _enabled = false;
let _flushQueue: DetectionStats[] = [];




function fnv1a(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24)) >>> 0;
  }
  return ("0000000" + h.toString(16)).slice(-8);
}







export function initDetectionTelemetry(): void {
  _stats = emptyStats();
  _flushQueue = [];
  let hostname = "";
  let url = "";
  try {
    if (typeof location !== "undefined") {
      hostname = location.hostname || "";
      url = location.href || "";
    }
  } catch {

  }
  _stats.page.hostnameHash = fnv1a(hostname);
  _stats.page.url = url;
  _stats.page.startedAt = Date.now();
}







export function setDetectionTelemetryEnabled(enabled: boolean): void {
  _enabled = enabled;
}


export function isDetectionTelemetryEnabled(): boolean {
  return _enabled;
}


export function getDetectionStats(): Readonly<DetectionStats> {
  return _stats;
}




export function recordPairDetected(intent: keyof DetectionStats["pairsDetected"]): void {
  if (!_enabled) return;
  _stats.pairsDetected[intent] += 1;
}


export function recordOverlayOpened(
kind: keyof DetectionStats["overlaysOpened"])
: void {
  if (!_enabled) return;
  _stats.overlaysOpened[kind] += 1;
}




export function recordOverlayDoubt(reason: string): void {
  if (!_enabled) return;
  _stats.overlaysOpenedWithDoubt[reason] = (_stats.overlaysOpenedWithDoubt[reason] ?? 0) + 1;
}




export function recordOverlaySuppressed(reason: string): void {
  if (!_enabled) return;
  _stats.overlaysSuppressed[reason] = (_stats.overlaysSuppressed[reason] ?? 0) + 1;
}












export function recordConfidenceSuppression(
score: number,
bucket: "low" | "medium")
: void {
  if (!_enabled) return;
  const key = `confidence_${bucket}_${Math.round(score)}`;
  _stats.overlaysSuppressed[key] = (_stats.overlaysSuppressed[key] ?? 0) + 1;
}


export function recordSubmissionObserved(): void {
  if (!_enabled) return;
  _stats.submissionsObserved += 1;
}


export function recordSavePrompted(): void {
  if (!_enabled) return;
  _stats.savesPrompted += 1;
}
export function recordSaveAccepted(): void {
  if (!_enabled) return;
  _stats.savesAccepted += 1;
}
export function recordSaveRejected(): void {
  if (!_enabled) return;
  _stats.savesRejected += 1;
}



export function recordFathomPrediction(confidence: number): void {
  if (!_enabled) return;
  _stats.fathomPredictions += 1;
  if (confidence >= 60) _stats.confidenceDistribution.high += 1;else
  if (confidence >= 30) _stats.confidenceDistribution.medium += 1;else
  _stats.confidenceDistribution.low += 1;
}


export function recordCardContextDetected(): void {
  if (!_enabled) return;
  _stats.cardContextDetected += 1;
}


export function recordTotpFieldDetected(): void {
  if (!_enabled) return;
  _stats.totpFieldsDetected += 1;
}


export function recordHoneypotDetected(): void {
  if (!_enabled) return;
  _stats.honeypotsDetected += 1;
}


export function recordIframePicked(): void {
  if (!_enabled) return;
  _stats.iframesPicked += 1;
}


export function recordIframeSkippedBlacklist(): void {
  if (!_enabled) return;
  _stats.iframesSkippedBlacklist += 1;
}


export function recordActiveFormSwap(): void {
  if (!_enabled) return;
  _stats.activeFormSwaps += 1;
}


export function recordActivePairSwap(): void {
  if (!_enabled) return;
  _stats.activePairSwaps += 1;
}




export function recordFillAttempt(strategy: keyof DetectionStats["fillAttempts"]): void {
  if (!_enabled) return;
  _stats.fillAttempts[strategy] += 1;
}


export function recordFillSuccess(strategy: keyof DetectionStats["fillSuccesses"]): void {
  if (!_enabled) return;
  _stats.fillSuccesses[strategy] += 1;
}


export function recordFillMismatch(fieldType: string): void {
  if (!_enabled) return;
  _stats.fillMismatches[fieldType] = (_stats.fillMismatches[fieldType] ?? 0) + 1;
}




export function __resetDetectionStats(): void {
  _stats = emptyStats();
  _flushQueue = [];
}





export function queueForFlush(): void {
  if (!_enabled) return;
  _flushQueue.push(_stats);
}


export function drainFlushQueue(): ReadonlyArray<Readonly<DetectionStats>> {
  const out = _flushQueue;
  _flushQueue = [];
  return out;
}


export function formatStatsReport(): string {
  const s = _stats;
  const lines: string[] = [];
  lines.push("┌─ VaultKeepR detection stats ─────────────────────────");
  lines.push(`│ Hostname hash: ${s.page.hostnameHash}    Started: ${new Date(s.page.startedAt).toISOString()}`);
  lines.push(`│ URL: ${s.page.url.slice(0, 100)}`);
  lines.push("│");
  lines.push("│ Pairs detected:");
  for (const [k, v] of Object.entries(s.pairsDetected)) {
    if (v > 0) lines.push(`│   ${k.padEnd(16)} ${v}`);
  }
  if (Object.values(s.pairsDetected).every((v) => v === 0)) {
    lines.push("│   (none)");
  }
  lines.push("│");
  lines.push("│ Overlays opened:");
  for (const [k, v] of Object.entries(s.overlaysOpened)) {
    if (v > 0) lines.push(`│   ${k.padEnd(16)} ${v}`);
  }
  if (Object.values(s.overlaysOpened).every((v) => v === 0)) {
    lines.push("│   (none)");
  }
  if (Object.keys(s.overlaysOpenedWithDoubt).length > 0) {
    lines.push("│");
    lines.push("│ Overlays opened with doubt (potential FP):");
    for (const [k, v] of Object.entries(s.overlaysOpenedWithDoubt)) {
      lines.push(`│   ${k.padEnd(32)} ${v}`);
    }
  }
  if (Object.keys(s.overlaysSuppressed).length > 0) {
    lines.push("│");
    lines.push("│ Overlays suppressed (potential FN):");
    for (const [k, v] of Object.entries(s.overlaysSuppressed)) {
      lines.push(`│   ${k.padEnd(32)} ${v}`);
    }
  }
  lines.push("│");
  lines.push(`│ Fathom predictions: ${s.fathomPredictions}`);
  lines.push(`│   high (>=60): ${s.confidenceDistribution.high}`);
  lines.push(`│   medium (30-59): ${s.confidenceDistribution.medium}`);
  lines.push(`│   low (<30): ${s.confidenceDistribution.low}`);
  lines.push("│");
  lines.push(`│ Submissions: ${s.submissionsObserved}`);
  lines.push(`│ Save prompts: ${s.savesPrompted} (accepted: ${s.savesAccepted}, rejected: ${s.savesRejected})`);

  const totalFills = Object.values(s.fillAttempts).reduce((a, b) => a + b, 0);
  const totalSuccesses = Object.values(s.fillSuccesses).reduce((a, b) => a + b, 0);
  if (totalFills > 0) {
    lines.push("│");
    lines.push(`│ Fill attempts: ${totalFills} (success: ${totalSuccesses})`);
    for (const [k, v] of Object.entries(s.fillAttempts)) {
      const succ = s.fillSuccesses[k as keyof typeof s.fillSuccesses];
      if (v > 0) {
        lines.push(`│   ${k.padEnd(16)} attempts=${v} success=${succ}`);
      }
    }
    if (Object.keys(s.fillMismatches).length > 0) {
      lines.push("│ Fill mismatches:");
      for (const [k, v] of Object.entries(s.fillMismatches)) {
        lines.push(`│   ${k.padEnd(32)} ${v}`);
      }
    }
  }
  lines.push("└─────────────────────────────────────────────────────────");
  return lines.join("\n");
}



export function exposeDetectionStatsToDevTools(): void {
  if (typeof window === "undefined") return;
  try {
    (window as unknown as {__vk_detection_stats: unknown;}).__vk_detection_stats = {
      getStats: getDetectionStats,
      getReport: formatStatsReport,
      reset: __resetDetectionStats
    };
  } catch {

  }
}