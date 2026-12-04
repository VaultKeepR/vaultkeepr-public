const { requireNativeModule } = require("expo-modules-core");

/**
 * Native autofill store (Android only).
 * saveCredentials(json): encrypts a JSON credential array under a Keystore key.
 * isAutofillActive(): true when VaultKeepR is the system autofill provider.
 * openAutofillSettings(): opens the system autofill picker with VK preselected.
 */
const AutofillStore = requireNativeModule("AutofillStore");

module.exports = AutofillStore;
