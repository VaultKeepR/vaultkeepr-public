// Accessor for the native BiometricKeyStore (Android, C7). Loaded lazily so that code paths
// without the native module (node tests, other platforms) still import cleanly.

export interface BiometricKeyStoreNative {
  saveSecrets(json: string): Promise<boolean>;
  hasSecrets(): boolean;
  unlockSecrets(title: string, cancel: string): Promise<string | null>;
  clearSecrets(): Promise<void>;
}

let _store: BiometricKeyStoreNative | null | undefined;

export function biometricKeyStoreOrNull(): BiometricKeyStoreNative | null {
  if (_store === undefined) {
    try {
      _store = require("autofill-store/biometric") as BiometricKeyStoreNative;
    } catch {
      _store = null;
    }
  }
  return _store;
}

export function biometricKeyStore(): BiometricKeyStoreNative {
  const store = biometricKeyStoreOrNull();
  if (!store) throw new Error("Biometric key store unavailable");
  return store;
}
