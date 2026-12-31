// Tests must never touch the real OS keychain. The CLI identity default is an
// explicit passphrase-encrypted test file; storage tests pass their own env /
// keychain adapters to exercise OS-keychain, migration and failure branches.
process.env.VK_IDENTITY_STORAGE = "passphrase";
process.env.VK_IDENTITY_PASSPHRASE = "test-identity-passphrase";
