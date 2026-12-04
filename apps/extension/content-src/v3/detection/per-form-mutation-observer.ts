



















































import { logger } from "@vaultkeepr/logger";
export const PER_FORM_DEBOUNCE_MS = 200;


const WATCHED_ATTRIBUTES = [
"type",
"name",
"id",
"autocomplete",
"placeholder",
"aria-label",
"disabled",
"hidden",
"value"] as
const;



export interface PerFormMutationCallbacks {




  onFormAdded?: (form: HTMLFormElement) => void;




  onFormRemoved?: (form: HTMLFormElement) => void;





  onFormMutation: (form: HTMLFormElement) => void;
}

export interface PerFormMutationManager {

  start(): void;

  stop(): void;

  observedFormCount(): number;

  isRunning(): boolean;
}



export function createPerFormMutationObserver(
callbacks: PerFormMutationCallbacks,
options: {debounceMs?: number;} = {})
: PerFormMutationManager {
  const debounceMs = options.debounceMs ?? PER_FORM_DEBOUNCE_MS;
  const perFormObservers = new Map<HTMLFormElement, MutationObserver>();
  const perFormTimers = new Map<HTMLFormElement, ReturnType<typeof setTimeout>>();
  let topLevelObserver: MutationObserver | null = null;
  let running = false;

  function isLoginRelevantForm(node: Node): node is HTMLFormElement {
    if (!(node instanceof HTMLFormElement)) return false;


    return node.querySelector(
      'input[type="password"], input[type="email"], input[type="text"], input[type="tel"]'
    ) !== null;
  }

  function scheduleMutationCallback(form: HTMLFormElement): void {
    if (perFormTimers.has(form)) return;
    const timer = setTimeout(() => {
      perFormTimers.delete(form);
      if (!form.isConnected) return;
      try {
        callbacks.onFormMutation(form);
      } catch {

      }
    }, debounceMs);
    perFormTimers.set(form, timer);
  }

  function observeForm(form: HTMLFormElement): void {
    if (perFormObservers.has(form)) return;
    const observer = new MutationObserver((mutations) => {



      const relevant = mutations.some((m) => {
        if (m.type === "childList") {
          return Array.from(m.addedNodes).some(
            (n) =>
            n.nodeType === Node.ELEMENT_NODE && (
            (n as Element).tagName === "INPUT" ||
            (n as Element).tagName === "SELECT" ||
            (n as Element).tagName === "TEXTAREA" ||
            (n as Element).querySelector?.("input, select, textarea") !==
            null)
          );
        }
        if (m.type === "attributes") {
          return m.target instanceof HTMLInputElement;
        }
        return false;
      });
      if (relevant) {
        scheduleMutationCallback(form);
      }
    });
    observer.observe(form, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: [...WATCHED_ATTRIBUTES]
    });
    perFormObservers.set(form, observer);
  }

  function unobserveForm(form: HTMLFormElement): void {
    const observer = perFormObservers.get(form);
    if (observer) {
      observer.disconnect();
      perFormObservers.delete(form);
    }
    const timer = perFormTimers.get(form);
    if (timer) {
      clearTimeout(timer);
      perFormTimers.delete(form);
    }
  }

  function onTopLevelMutation(mutations: MutationRecord[]): void {
    let added = 0;
    let removed = 0;
    for (const m of mutations) {

      for (const node of Array.from(m.addedNodes)) {
        if (node.nodeType !== Node.ELEMENT_NODE) continue;
        const el = node as Element;

        if (el instanceof HTMLFormElement && isLoginRelevantForm(el)) {
          observeForm(el);
          added++;
          try {
            callbacks.onFormAdded?.(el);
          } catch {

          }
        }

        const nestedForms = el.querySelectorAll?.("form") ?? [];
        for (const nested of Array.from(nestedForms)) {
          if (isLoginRelevantForm(nested)) {
            observeForm(nested);
            added++;
            try {
              callbacks.onFormAdded?.(nested);
            } catch {

            }
          }
        }
      }

      for (const node of Array.from(m.removedNodes)) {
        if (node.nodeType !== Node.ELEMENT_NODE) continue;
        const el = node as Element;
        const formsToCheck: Element[] = [];
        if (el instanceof HTMLFormElement) formsToCheck.push(el);
        formsToCheck.push(...Array.from(el.querySelectorAll?.("form") ?? []));
        for (const f of formsToCheck) {
          const form = f as HTMLFormElement;
          if (perFormObservers.has(form)) {
            unobserveForm(form);
            removed++;
            try {
              callbacks.onFormRemoved?.(form);
            } catch {

            }
          }
        }
      }
    }
    if (added > 0 || removed > 0) {
      if (typeof console !== "undefined") {
        logger.debug(
          `[VK-DEBUG] PerFormMutationManager: top-level added=${added} removed=${removed} total=${perFormObservers.size}`
        );
      }
    }
  }

  function start(): void {
    if (running) return;
    if (typeof MutationObserver === "undefined") return;
    running = true;




    topLevelObserver = new MutationObserver(onTopLevelMutation);
    topLevelObserver.observe(document.body, {
      childList: true,
      subtree: true
    });

    for (const form of Array.from(document.querySelectorAll("form"))) {
      if (isLoginRelevantForm(form)) {
        observeForm(form);
        try {
          callbacks.onFormAdded?.(form);
        } catch {

        }
      }
    }
  }

  function stop(): void {
    if (!running) return;
    running = false;
    if (topLevelObserver) {
      topLevelObserver.disconnect();
      topLevelObserver = null;
    }
    for (const observer of perFormObservers.values()) {
      observer.disconnect();
    }
    perFormObservers.clear();
    for (const timer of perFormTimers.values()) {
      clearTimeout(timer);
    }
    perFormTimers.clear();
  }

  return {
    start,
    stop,
    observedFormCount: () => perFormObservers.size,
    isRunning: () => running
  };
}