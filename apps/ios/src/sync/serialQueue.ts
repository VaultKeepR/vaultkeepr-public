/**
 * Runs tasks one after the other: a task starts only when the previous one has settled (resolved or rejected).
 * Used for the WebView Argon2 bridge, which keeps a single pending computation: two overlapping calls would
 * cancel each other or receive each other's result.
 */
export function createSerialQueue(): <T>(task: () => Promise<T>) => Promise<T> {
  let tail: Promise<unknown> = Promise.resolve();
  return <T>(task: () => Promise<T>): Promise<T> => {
    const next = tail.then(task, task);
    tail = next.then(() => undefined, () => undefined);
    return next;
  };
}
