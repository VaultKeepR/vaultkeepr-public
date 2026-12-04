











import { useCallback, useEffect, useRef } from "react";

export interface UseTimersApi {

  setTimeout: (cb: () => void, ms: number) => () => void;

  setInterval: (cb: () => void, ms: number) => () => void;

  clearAll: () => void;
}

export function useTimers(): UseTimersApi {
  const timeoutsRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());
  const intervalsRef = useRef<Set<ReturnType<typeof setInterval>>>(new Set());

  const schedTimeout = useCallback((cb: () => void, ms: number) => {
    const id = globalThis.setTimeout(() => {
      timeoutsRef.current.delete(id);
      cb();
    }, ms);
    timeoutsRef.current.add(id);
    return () => {
      timeoutsRef.current.delete(id);
      globalThis.clearTimeout(id);
    };
  }, []);

  const schedInterval = useCallback((cb: () => void, ms: number) => {
    const id = globalThis.setInterval(cb, ms);
    intervalsRef.current.add(id);
    return () => {
      intervalsRef.current.delete(id);
      globalThis.clearInterval(id);
    };
  }, []);

  const clearAll = useCallback(() => {
    for (const t of timeoutsRef.current) globalThis.clearTimeout(t);
    for (const i of intervalsRef.current) globalThis.clearInterval(i);
    timeoutsRef.current.clear();
    intervalsRef.current.clear();
  }, []);

  useEffect(() => {
    const timeouts = timeoutsRef.current;
    const intervals = intervalsRef.current;
    return () => {
      for (const t of timeouts) globalThis.clearTimeout(t);
      for (const i of intervals) globalThis.clearInterval(i);
      timeouts.clear();
      intervals.clear();
    };
  }, []);

  return { setTimeout: schedTimeout, setInterval: schedInterval, clearAll };
}