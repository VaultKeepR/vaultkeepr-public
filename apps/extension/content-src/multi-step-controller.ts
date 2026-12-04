












import { logger } from "@vaultkeepr/logger";
import { simulateUserFill } from "./fill-handler";
import { isTotpField, findTotpInput } from "./totp-detector";

const STEP_TIMEOUT_MS = 5000;
const MAX_STEPS = 5;

interface MultiStepState {
  step: "email" | "password" | "totp" | "identity" | "card" | "done";
  username: string;
  password: string;
  entryUrl?: string;
  stepCount: number;
  tabId?: number;
}

let _currentState: MultiStepState | null = null;
let _stepTimer: ReturnType<typeof setTimeout> | null = null;

function loadState(): MultiStepState | null {





  return _currentState;
}

function saveState(state: MultiStepState): void {
  _currentState = state;
}

function clearState(): void {
  _currentState = null;
  if (_stepTimer) clearTimeout(_stepTimer);
  _stepTimer = null;
}





export function startMultiStepLogin(
username: string,
password: string,
entryUrl?: string)
: void {
  clearState();
  _currentState = {
    step: "email",
    username,
    password,
    entryUrl,
    stepCount: 0
  };
  saveState(_currentState);
  logger.debug("[VK] Multi-step: started email step");
}






export function startMultiStepIdentity(entryUrl?: string): void {
  clearState();
  _currentState = {
    step: "identity",
    username: "",
    password: "",
    entryUrl,
    stepCount: 0
  };
  saveState(_currentState);
  logger.debug("[VK] Multi-step: started identity step");
}





export function advanceMultiStep(): boolean {
  if (!_currentState) return false;
  if (_currentState.step === "done") return false;
  if (_currentState.stepCount >= MAX_STEPS) {
    clearState();
    return false;
  }

  if (_currentState.step === "email") {
    _currentState.step = "password";
    _currentState.stepCount++;
    saveState(_currentState);


    _stepTimer = setTimeout(() => {
      logger.warn("[VK] Multi-step: timeout waiting for password page");
      clearState();
    }, STEP_TIMEOUT_MS);

    logger.debug("[VK] Multi-step: advanced to password step");
    return true;
  }

  if (_currentState.step === "password") {
    _currentState.step = "totp";
    _currentState.stepCount++;
    saveState(_currentState);
    _stepTimer = setTimeout(() => {
      logger.warn("[VK] Multi-step: timeout waiting for TOTP page");
      clearState();
    }, STEP_TIMEOUT_MS);
    logger.debug("[VK] Multi-step: advanced to totp step");
    return true;
  }

  if (_currentState.step === "totp") {
    _currentState.step = "done";
    saveState(_currentState);
    logger.debug("[VK] Multi-step: completed");
    clearState();
    return false;
  }





  if (_currentState.step === "identity") {
    _currentState.step = "card";
    _currentState.stepCount++;
    saveState(_currentState);
    _stepTimer = setTimeout(() => {
      logger.warn("[VK] Multi-step: timeout waiting for card step");
      clearState();
    }, STEP_TIMEOUT_MS);
    logger.debug("[VK] Multi-step: advanced to card step");
    return true;
  }

  if (_currentState.step === "card") {
    _currentState.step = "done";
    saveState(_currentState);
    logger.debug("[VK] Multi-step: completed");
    clearState();
    return false;
  }

  return false;
}





export function getMultiStepCredentials(): {
  username: string;
  password: string;
  entryUrl?: string;
} | null {
  const state = _currentState || loadState();
  if (!state || state.step !== "password" && state.step !== "totp") return null;
  return {
    username: state.username,
    password: state.password,
    entryUrl: state.entryUrl
  };
}





export function checkMultiStepPage(): boolean {
  const state = _currentState || loadState();
  if (!state) return false;


  if (state.step === "totp") {
    const totpField = findTotpInput();
    if (!totpField) return false;




    try {
      chrome.runtime.sendMessage({ type: "IFRAME_USER_DISMISS" }, () => {});
    } catch {}
    return true;
  }

  const creds = getMultiStepCredentials();
  if (!creds) return false;





  if (state.entryUrl) {
    try {
      const entryHost = new URL(state.entryUrl).hostname.replace(/^www\./, "").toLowerCase();
      const currentHost = window.location.hostname.replace(/^www\./, "").toLowerCase();
      if (entryHost && currentHost && entryHost !== currentHost) {
        logger.warn("[VK] multi-step: hostname mismatch, aborting auto-fill");
        clearState();
        return false;
      }
    } catch {
      clearState();
      return false;
    }
  }


  const passwordField = document.querySelector<HTMLInputElement>(
    'input[type="password"]'
  );
  if (!passwordField) return false;


  const usernameField = document.querySelector<HTMLInputElement>(
    'input[type="text"][autocomplete="email"], input[type="email"], input[autocomplete="username"]'
  );


  if (usernameField && !usernameField.value && creds.username) {
    simulateUserFill(usernameField, creds.username);
  }


  if (passwordField) {
    simulateUserFill(passwordField, creds.password);
  }






  return true;
}

export function getMultiStepState(): MultiStepState | null {
  return _currentState || loadState();
}