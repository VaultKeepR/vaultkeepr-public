const { requireNativeModule } = require("expo-modules-core");

/**
 * Native biometric unlock store (Android only, C7).
 * saveSecrets(json): wraps the secrets under a hardware-backed key; no prompt.
 * unlockSecrets(title, cancel): one BiometricPrompt; resolves the JSON, or null.
 * hasSecrets(), clearSecrets(): presence check and removal (key included).
 */
module.exports = requireNativeModule("BiometricKeyStore");
