
















import { useEffect, useLayoutEffect, useRef, useState } from "react";

type AnchorListener = (anchor: HTMLElement | null) => void;

let _current: HTMLElement | null = null;
const _listeners = new Set<AnchorListener>();

export function getActiveAnchor(): HTMLElement | null {
  return _current;
}

export function setActiveAnchor(next: HTMLElement | null): void {
  if (next === _current) return;
  _current = next;




  try {
    if (typeof window !== "undefined") {
      (window as unknown as {__vk_activeAnchor?: HTMLElement | null;}).__vk_activeAnchor = next;
    }
  } catch {

  }
  for (const l of _listeners) l(next);
}

export function useAnchor(): HTMLElement | null {




  const [anchor, setAnchor] = useState<HTMLElement | null>(() => _current);


  const lastSeenRef = useRef<HTMLElement | null>(_current);
  useLayoutEffect(() => {
    const listener: AnchorListener = (a) => {
      lastSeenRef.current = a;
      setAnchor(a);
    };
    _listeners.add(listener);


    if (_current !== lastSeenRef.current) {
      lastSeenRef.current = _current;
      setAnchor(_current);
    }
    return () => {
      _listeners.delete(listener);
    };
  }, []);
  return anchor;
}