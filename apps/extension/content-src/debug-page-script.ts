






(function () {
  "use strict";
  const w = window;
  if (w.__vk_v3) return;

  const REQ_EVENT = "vk-debug-request";
  const RES_EVENT = "vk-debug-response";
  let msgId = 0;
  const pending = new Map();

  document.addEventListener(RES_EVENT, (e) => {
    const { id, result, error } = (e as CustomEvent).detail || {};
    const p = pending.get(id);
    if (p) {
      p.resolve(result);
      pending.delete(id);
    }
  });

  function call(method: string, args: unknown) {
    return new Promise((resolve) => {
      const id = ++msgId;
      pending.set(id, { resolve });
      document.dispatchEvent(new CustomEvent(REQ_EVENT, { detail: { id, method, args } }));
      setTimeout(() => {if (pending.has(id)) {pending.delete(id);resolve(null);}}, 10000);
    });
  }

  w.__vk_v3 = {
    classifyFields: () => call("classifyFields", []),
    fathomPredict: () => call("fathomPredict", []),
    getActivePair: () => call("getActivePair", []),
    telemetry: () => call("telemetry", []),
    pickedIframe: () => call("pickedIframe", [])
  } as unknown as NonNullable<typeof w.__vk_v3>;
})();