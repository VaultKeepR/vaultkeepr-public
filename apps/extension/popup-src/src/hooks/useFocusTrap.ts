import { useEffect, useRef, type RefObject } from "react";







export function useFocusTrap(
containerRef: RefObject<HTMLElement | null>,
active: boolean,
onEscape?: () => void)
{
  const previousFocus = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!active || !containerRef.current) return;


    previousFocus.current = document.activeElement as HTMLElement;



    const FOCUSABLE_SELECTOR =
    'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"]), [contenteditable="true"], [contenteditable=""], audio[controls], video[controls]';


    const focusable = containerRef.current.querySelectorAll<HTMLElement>(
      FOCUSABLE_SELECTOR
    );
    if (focusable.length > 0) {




      focusable[0].focus();
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && onEscape) {
        e.preventDefault();
        onEscape();
        return;
      }
      if (e.key !== "Tab" || !containerRef.current) return;

      const els = containerRef.current.querySelectorAll<HTMLElement>(
        FOCUSABLE_SELECTOR
      );
      if (els.length === 0) return;

      const first = els[0];
      const last = els[els.length - 1];

      if (e.shiftKey) {
        if (document.activeElement === first) {
          e.preventDefault();
          last.focus();
        }
      } else {
        if (document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);

      previousFocus.current?.focus();
    };
  }, [active, containerRef, onEscape]);
}