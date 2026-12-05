import { vi, describe, it } from "vitest";
import { createFormManager } from "./content-src/v3/detection/form-manager.ts";

vi.useFakeTimers();
const detectCalls = [];
const m = createFormManager({
  detect: () => detectCalls.push(Date.now()),
  throttleMs: 100
});
console.log("t=0: call 1");
m.runDetection();
console.log("after call 1, _lastRunAt:", m.getState().detectionAt);

await vi.advanceTimersByTimeAsync(10);
console.log("t=10: call 2");
m.runDetection();

await vi.advanceTimersByTimeAsync(10);
console.log("t=20: call 3");
m.runDetection();

await vi.runAllTimersAsync();
console.log("detect calls:", detectCalls.length);