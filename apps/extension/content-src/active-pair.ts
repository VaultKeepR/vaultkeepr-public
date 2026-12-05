


















import type { LoginPair } from "./login-detect";
import { recordActiveFormSwap, recordActivePairSwap } from "./v3/detection/telemetry";

let _activePair: LoginPair | null = null;
let _activeForm: HTMLFormElement | null = null;

const _pairListeners = new Set<(p: LoginPair | null) => void>();
const _formListeners = new Set<(f: HTMLFormElement | null) => void>();










export function getActivePair(): LoginPair | null {
  return _activePair;
}






export function getActiveForm(): HTMLFormElement | null {
  return _activeForm;
}











export function setActivePair(pair: LoginPair | null): void {
  const oldPair = _activePair;
  _activePair = pair;
  const newForm = pair ? pair.form : _activeForm;
  if (newForm !== _activeForm) {
    _activeForm = newForm;
    recordActiveFormSwap();
    for (const l of _formListeners) {
      try {
        l(newForm);
      } catch {

      }
    }
  }
  if (pair !== oldPair) {
    recordActivePairSwap();
    for (const l of _pairListeners) {
      try {
        l(pair);
      } catch {

      }
    }
  }
}









export function setActiveForm(form: HTMLFormElement | null): void {
  if (form === _activeForm) return;
  _activeForm = form;
  recordActiveFormSwap();
  if (_activePair && _activePair.form !== form) {
    _activePair = null;
    recordActivePairSwap();
    for (const l of _pairListeners) {
      try {
        l(null);
      } catch {

      }
    }
  }
  for (const l of _formListeners) {
    try {
      l(form);
    } catch {

    }
  }
}





export function onActivePairChange(
listener: (p: LoginPair | null) => void)
: () => void {
  _pairListeners.add(listener);
  try {
    listener(_activePair);
  } catch {

  }
  return () => {
    _pairListeners.delete(listener);
  };
}





export function onActiveFormChange(
listener: (f: HTMLFormElement | null) => void)
: () => void {
  _formListeners.add(listener);
  try {
    listener(_activeForm);
  } catch {

  }
  return () => {
    _formListeners.delete(listener);
  };
}





export function getFormOfElement(el: HTMLElement | null): HTMLFormElement | null {
  if (!el) return null;
  let cur: HTMLElement | null = el;
  while (cur && cur.tagName !== "FORM") {
    cur = cur.parentElement;
  }
  return cur as HTMLFormElement | null;
}





export function __resetActivePair(): void {
  _activePair = null;
  _activeForm = null;
  _pairListeners.clear();
  _formListeners.clear();
}
















export function setActivePairFromAnchor(
anchor: HTMLElement | null,
findPairForAnchor: (anchor: HTMLInputElement) => LoginPair | null)
: void {
  const form = getFormOfElement(anchor);
  if (form) {
    setActiveForm(form);
  } else {
    setActiveForm(null);
  }
  if (anchor instanceof HTMLInputElement) {
    const pair = findPairForAnchor(anchor);
    if (pair) {
      setActivePair(pair);
      return;
    }
  }


  setActivePair(null);
}