































const RE_AUTOFILL_MAX = 3;

import { dispatchFillEvent } from "../../fill-events";

export interface ReAutofillHandle {

  stop: () => void;

  count: number;
}

export interface ReAutofillOptions {





  onlyIfEmpty?: boolean;




  matches?: (current: string, target: string) => boolean;





  fill?: (field: HTMLInputElement, value: string) => Promise<boolean> | boolean;
}








export function setupReAutofill(
field: HTMLInputElement,
value: string,
options: ReAutofillOptions = {})
: ReAutofillHandle {
  const handle: ReAutofillHandle = {
    count: 0,
    stop: () => {}
  };
  const onlyIfEmpty = options.onlyIfEmpty ?? false;
  const matches = options.matches ?? defaultMatches;
  const fill = options.fill ?? defaultFill;
  const shouldRefill = (current: string): boolean => {
    if (onlyIfEmpty) return current === "" || !matches(current, value);
    return !matches(current, value);
  };
  const handler = async () => {

    if (document.activeElement === field) return;

    if (!shouldRefill(field.value)) return;
    if (handle.count >= RE_AUTOFILL_MAX) return;
    handle.count += 1;
    try {
      await fill(field, value);
    } catch {

    }
  };



  field.addEventListener("blur", handler, { passive: true });

  const onPageHide = () => handle.stop();
  window.addEventListener("pagehide", onPageHide, { once: true });
  handle.stop = () => {
    field.removeEventListener("blur", handler);
    window.removeEventListener("pagehide", onPageHide);
  };
  return handle;
}

function defaultMatches(a: string, b: string): boolean {
  if (a === b) return true;
  return a.replace(/[\s\-_]/g, "") === b.replace(/[\s\-_]/g, "");
}

async function defaultFill(field: HTMLInputElement, value: string): Promise<boolean> {
  field.value = value;
  // Page-world events: this watcher refills on framework re-renders, and a
  // content-compartment event makes the page's own React listeners throw
  // ("Permission denied") in Firefox.
  dispatchFillEvent(field, "input");
  return true;
}