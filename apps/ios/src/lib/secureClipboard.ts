


import { AppState, type AppStateStatus } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Clipboard from "expo-clipboard";

/** AsyncStorage key written by the Settings toggle. */
export const CLIPBOARD_CLEAR_SETTING_KEY = "vaultkeeper_clipboard_clear";

const DEFAULT_DELAY_MS = 15_000;


const BACKGROUND_GRACE_MS = 5_000;





let _pendingWipeTimer: ReturnType<typeof setTimeout> | null = null;
let _wipeDeadline = 0;

function _wipeClipboardNow(): void {
  if (_pendingWipeTimer) {
    clearTimeout(_pendingWipeTimer);
    _pendingWipeTimer = null;
  }
  _wipeDeadline = 0;
  Clipboard.setStringAsync("").catch(() => {});
}


let _backgroundWipeTimer: ReturnType<typeof setTimeout> | null = null;
AppState.addEventListener("change", (nextState: AppStateStatus) => {
  if (nextState === "background" || nextState === "inactive") {
    if (_wipeDeadline > 0 && !_backgroundWipeTimer) {



      _backgroundWipeTimer = setTimeout(() => {
        _wipeClipboardNow();
        (_backgroundWipeTimer as any) = null;
      }, BACKGROUND_GRACE_MS);
    }
  } else if (nextState === "active") {
    if (_backgroundWipeTimer) {
      clearTimeout(_backgroundWipeTimer);
      (_backgroundWipeTimer as any) = null;
    }


    if (_wipeDeadline > 0 && Date.now() >= _wipeDeadline) {
      _wipeClipboardNow();
    }
  }
});

/** True unless the user turned auto-clear off in Settings. */
async function _isAutoClearEnabled(): Promise<boolean> {
  try {
    const v = await AsyncStorage.getItem(CLIPBOARD_CLEAR_SETTING_KEY);
    return v !== "false";
  } catch {
    return true;
  }
}

export async function copyWithAutoClear(
text: string,
opts?: {delayMs?: number;})
: Promise<void> {
  if (!text) return;


  if (_pendingWipeTimer) {
    clearTimeout(_pendingWipeTimer);
    _pendingWipeTimer = null;
  }
  if (_backgroundWipeTimer) {
    clearTimeout(_backgroundWipeTimer);
    (_backgroundWipeTimer as any) = null;
  }

  await Clipboard.setStringAsync(text);

  if (!(await _isAutoClearEnabled())) {
    // Opt-out: leave the value for the user to clear themselves. _wipeDeadline
    // stays 0 so the AppState background wipe does not fire either.
    _wipeDeadline = 0;
    return;
  }

  const delay = opts?.delayMs ?? DEFAULT_DELAY_MS;
  _wipeDeadline = Date.now() + delay;


  _pendingWipeTimer = setTimeout(() => {
    _pendingWipeTimer = null;
    _wipeDeadline = 0;
    Clipboard.setStringAsync("").catch(() => {});
  }, delay);
}