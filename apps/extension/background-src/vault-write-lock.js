













let _vaultWriteMutex = Promise.resolve();

export function withVaultWriteLock(fn) {
  const run = _vaultWriteMutex.then(fn, fn);
  _vaultWriteMutex = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}