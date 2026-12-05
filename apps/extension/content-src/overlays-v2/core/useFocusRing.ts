






















import { focusable } from "./theme";

export interface UseFocusRingResult {
  onFocus: (e: React.FocusEvent<HTMLElement>) => void;
  onBlur: (e: React.FocusEvent<HTMLElement>) => void;
}

export function useFocusRing(): UseFocusRingResult {
  return {
    onFocus: (e) => {
      e.currentTarget.style.outline = focusable.outline;
      e.currentTarget.style.boxShadow = focusable.boxShadow;
    },
    onBlur: (e) => {
      e.currentTarget.style.outline = "none";
      e.currentTarget.style.boxShadow = "none";
    }
  };
}