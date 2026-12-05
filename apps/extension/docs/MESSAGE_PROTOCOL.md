# VaultKeepR Extension — Message Protocol Reference

> This document describes every `chrome.runtime.sendMessage()` message type handled by the background service worker. The message protocol is the central nervous system of the extension — it connects the popup, content script, and background.

---

## General Format

All messages are plain objects with a `type: string` field. Responses use `sendResponse()` in the Chrome runtime message pattern.

The background uses `sanitizeForChromeMessage()` to strip BigInt, functions, circular references, and symbols before calling `sendResponse()`.

---

## Vault CRUD

### SAVE_ENTRY
Save (or upsert) a credential entry.
- **From**: popup, content script
- **Payload**: `{ type: "SAVE_ENTRY", data: { url, username, password, folder?, notes?, totpSecret?, notesMasked? } }`
- **Response**: `{ ok: boolean, savedLocal: boolean }`
- **Side effect**: triggers `performExtensionIpfsAutosave()`

### ADD_ENTRY
Add a new credential entry (no dedup).
- **Payload**: same as SAVE_ENTRY
- **Response**: `{ ok: boolean, savedLocal: boolean }`

### UPDATE_ENTRY
Update an existing entry.
- **Payload**: `{ type: "UPDATE_ENTRY", data: { id, url?, username?, password?, ... } }`
- **Response**: `{ ok: boolean, savedLocal: boolean }`

### DELETE_ENTRY
Delete an entry by ID.
- **Payload**: `{ type: "DELETE_ENTRY", data: { id } }`
- **Response**: `{ ok: boolean, savedLocal: boolean }`

### GET_VAULT_ENTRIES
Get all decrypted vault entries.
- **From**: popup, content script
- **Payload**: `{ type: "GET_VAULT_ENTRIES" }`
- **Response**: `{ entries: VaultEntry[], locked: boolean, isPremium: boolean }`

### GET_PENDING_SAVE
Check if there's a pending credential save from a form submission.
- **Payload**: `{ type: "GET_PENDING_SAVE" }`
- **Response**: `{ pendingSave: { url, username, password } | null }`

---

## Authentication

### CREATE_LOCAL_VAULT
Create a new local vault with a master password.
- **Payload**: `{ type: "CREATE_LOCAL_VAULT", password: string }`
- **Validates**: password length >= 8
- **Side effects**: clears all previous vault state, sets `vaultEntries: []`, `vaultLocked: false`
- **Response**: `{ ok: boolean }` or `{ ok: false, error: string }`

### UNLOCK_FROM_IPFS
Unlock vault by fetching encrypted data from IPFS and decrypting it. Complex flow with multiple address fallbacks (HW v2 Argon2id → v1 keccak256 → WC legacy).
- **Payload**: `{ type: "UNLOCK_FROM_IPFS", password: string }`
- **Response**: `{ ok: boolean }` or `{ ok: false, error: string }`
- **Side effects**: sets session vault data, triggers autosave delegation setup, optionally re-uploads vault under migrated address

### RESTORE_FROM_BACKUP
Restore vault from local encrypted backup.
- **Payload**: `{ type: "RESTORE_FROM_BACKUP", password: string }`
- **Response**: `{ ok: boolean, entries: VaultEntry[] }` or `{ ok: false, error: string }`

### RECOVER_FRAGMENTED
Recover vault from fragmented/Shamir-reconstructed data.
- **Payload**: `{ type: "RECOVER_FRAGMENTED", vault: object, password: string }`
- **Response**: `{ ok: boolean, entries: VaultEntry[] }`

### GET_EXTENSION_CONNECTED
Check if the vault is unlocked.
- **Payload**: `{ type: "GET_EXTENSION_CONNECTED" }`
- **Response**: `{ connected: boolean }`

### LOCK_VAULT
Lock the vault (clear session data).
- **Payload**: `{ type: "LOCK_VAULT" }`
- **Response**: `{ ok: boolean }` or `{ ok: false, error: string }`

---

## Delegation

### SIGN_UNLOCK_DELEGATION
Create a wallet signature for unlock delegation (allows autofill without re-entering password).
- **Payload**: `{ type: "SIGN_UNLOCK_DELEGATION" }`
- **Response**: `{ ok: boolean }` or `{ ok: false, error: string }`
- **Side effects**: stores delegation in local storage, broadcasts `DELEGATION_DONE`

### SIGN_AUTOSAVE_DELEGATION
Create a delegation for automatic IPFS saves.
- **Payload**: `{ type: "SIGN_AUTOSAVE_DELEGATION", hours?: number }`
- **Response**: `{ ok: boolean, expiryTimestamp?: number }` or `{ ok: false, error: string }`

### STORE_UNLOCK_DELEGATION
Store an unlock delegation (from external signing).
- **Payload**: `{ type: "STORE_UNLOCK_DELEGATION", address: string, signature: string }`
- **Response**: `{ ok: boolean }`

### GET_UNLOCK_DELEGATION_STATUS
Get the current unlock delegation status.
- **Payload**: `{ type: "GET_UNLOCK_DELEGATION_STATUS" }`
- **Response**: `{ status: "none" | "active" | "expired" | "otherWallet", expiresAtMs?: number, address?: string }`

### RENEW_UNLOCK_DELEGATION
Change delegation duration.
- **Payload**: `{ type: "RENEW_UNLOCK_DELEGATION", hours: number }`
- **Response**: `{ ok: boolean, status: string, expiresAtMs?: number }`

### GET_AUTOSAVE_DELEGATION
Get stored autosave delegation.
- **Payload**: `{ type: "GET_AUTOSAVE_DELEGATION", address?: string }`
- **Response**: delegation object or null

### GET_UNLOCK_DELEGATION_HOURS
Get the configured delegation hours.
- **Payload**: `{ type: "GET_UNLOCK_DELEGATION_HOURS" }`
- **Response**: number (24 | 168 | 336 | 720)

---

## IPFS Sync

### UPLOAD_TO_IPFS / UPLOAD_TO_STORACHA
Encrypt and upload vault to IPFS via API.
- **Payload**: `{ type: "UPLOAD_TO_IPFS", password?: string, useCachedPassword?: boolean, forceOverwrite?: boolean }`
- **Response**: `{ ok: boolean, cid?: string }` or `{ ok: false, error: string }`
- **Side effects**: polls CID for remote changes before overwriting, publishes CID, updates Storacha sync state, triggers legacy heartbeat

### LOAD_FROM_IPFS
Fetch vault data from IPFS (without decrypting).
- **Payload**: `{ type: "LOAD_FROM_IPFS" }`
- **Response**: raw payload or error

### SYNC_FROM_IPFS
Pull vault from IPFS and merge with local state via CRDT (Automerge).
- **Payload**: `{ type: "SYNC_FROM_IPFS", manual?: boolean }`
- **Response**: `{ ok: boolean, applied?: boolean }` or detailed result for manual sync

### REQUEST_IPFS_AUTOSAVE
Trigger an IPFS autosave.
- **Payload**: `{ type: "REQUEST_IPFS_AUTOSAVE" }`
- **Response**: `{ ok: boolean }` or `{ ok: false, error: string }`

### GET_LAST_UPLOAD_STATUS
Get the last IPFS upload status.
- **Payload**: `{ type: "GET_LAST_UPLOAD_STATUS" }`
- **Response**: `{ ok: boolean, cid?: string, error?: string, ts: number }` or null

### GET_STORACHA_SYNC
Get the last sync metadata.
- **Payload**: `{ type: "GET_STORACHA_SYNC" }`
- **Response**: `{ vaultCid, address, syncedAt, lastKnownUpdatedAt }` or null

### SYNC_STORACHA_FROM_TAB
Get sync state (from web app context).
- **Payload**: `{ type: "SYNC_STORACHA_FROM_TAB" }`
- **Response**: same as GET_STORACHA_SYNC

### CLEAR_PENDING_OPS
Clear pending offline operations.
- **Payload**: `{ type: "CLEAR_PENDING_OPS", entries?: VaultEntry[] }`

### GET_PENDING_OPS
Get pending offline operations.
- **Payload**: `{ type: "GET_PENDING_OPS" }`
- **Response**: array of pending ops

### GET_HAS_LOCAL_BACKUP
Check if a local backup exists.
- **Payload**: `{ type: "GET_HAS_LOCAL_BACKUP" }`
- **Response**: boolean

---

## Passkeys (WebAuthn)

### PASSKEY_CREATE
Create a passkey credential (software-generated, stored in vault).
- **Payload**: `{ type: "PASSKEY_CREATE", rpId, rpName?, userId, userName, userDisplayName?, challenge, origin }`
- **Response**: `{ ok: boolean, credentialId, attestationObject, clientDataJSON, publicKey, authenticatorData, transports }` or error

### PASSKEY_GET
Authenticate with a passkey.
- **Payload**: `{ type: "PASSKEY_GET", rpId, credentialId, challenge, origin }`
- **Response**: `{ ok: boolean, credentialId, authenticatorData, clientDataJSON, signature, userHandle }` or error

### PASSKEY_CHECK_AVAILABLE
Check if any passkeys exist for an RP.
- **Payload**: `{ type: "PASSKEY_CHECK_AVAILABLE", rpId, allowCredentials? }`
- **Response**: `{ ok: boolean, passkeys: { credentialId, userName, userDisplayName }[] }`

### PASSKEY_DELETE
Delete a stored passkey.
- **Payload**: `{ type: "PASSKEY_DELETE", credentialId }`
- **Response**: `{ ok: boolean }` or `{ ok: false, error: string }`

### PASSKEY_PRF_ENROLL
Enroll a passkey for PRF (biometric) unlock.
- **Payload**: `{ type: "PASSKEY_PRF_ENROLL", credentialId, prfSalt, prfKey, authenticatorType?, deviceName? }`
- **Response**: `{ ok: boolean }` or error

### PASSKEY_PRF_UNLOCK
Unlock vault via passkey biometrics.
- **Payload**: `{ type: "PASSKEY_PRF_UNLOCK", prfKey? }`
- **Response**: `{ ok: boolean, entries?: VaultEntry[] }` or `{ ok: false, error: string }`

### PASSKEY_PRF_DELETE
Remove a PRF credential.
- **Payload**: `{ type: "PASSKEY_PRF_DELETE", credentialId }`
- **Response**: `{ ok: boolean }`

---

## Content Script Messages

### FILL
Fill credentials into the login form.
- **From**: background (context menu, keyboard shortcut)
- **Payload**: `{ type: "FILL", username: string, password: string }`

### FILL_CARD
Fill credit card data into forms.
- **From**: background
- **Payload**: `{ type: "FILL_CARD", card: CardData }`

### FILL_IFRAME_FIELD
Fill a specific field in an iframe.
- **Payload**: `{ type: "FILL_IFRAME_FIELD", value, fieldType?, fieldName? }`

### COLLECT_CREDENTIALS
Collect credentials from the current login form.
- **From**: background (popup)
- **Payload**: `{ type: "COLLECT_CREDENTIALS" }`

### LOGIN_FORM_DETECTED
Sent by content script when it detects a login form on the page.
- **From**: content script
- **Payload**: `{ type: "LOGIN_FORM_DETECTED" }`
- **Side effect**: triggers badge refresh

### PENDING_CREDENTIAL_BEFORE_UNLOAD
Snapshot credentials before page navigation (for autosave prompt).
- **From**: content script (beforeunload)
- **Payload**: `{ type: "PENDING_CREDENTIAL_BEFORE_UNLOAD", data: { url, username, password } }`

### IFRAME_CARD_FIELD_FOCUSED / IFRAME_LOGIN_FIELD_FOCUSED
Notification from iframe content scripts when a card or login field is focused.
- **From**: content script (in iframe)
- **Payload**: includes fieldType, fieldName?, frameUrl
- **Response triggers**: `SHOW_CARD_OVERLAY` or `SHOW_LOGIN_OVERLAY_FROM_IFRAME` in top frame

### GET_TOTP_FOR_SITE
Get TOTP code for a specific site or entry.
- **From**: content script
- **Payload**: `{ type: "GET_TOTP_FOR_SITE", url: string, entryId?: string }`
- **Response**: `{ code: string, remaining: number, period: number, entryId: string }` or null

### SCHEDULE_CLIPBOARD_CLEAR
Schedule clipboard clearing after a copy operation.
- **From**: popup
- **Payload**: `{ type: "SCHEDULE_CLIPBOARD_CLEAR", delayMs?: number }`

### FILL_IDENTITY
Fill identity data into a form.
- **From**: popup
- **Payload**: `{ type: "FILL_IDENTITY", data: IdentityData }`

---

## Phishing & SLM / TOS

### VK_PHISHING_WARNING
Show a phishing warning overlay.
- **From**: background (webNavigation.onCommitted)
- **Payload**: `{ type: "VK_PHISHING_WARNING", data: PhishingResult, locale: string }`

### ASK_SLM_TOS
Analyze Terms of Service text using the SLM engine.
- **From**: popup
- **Payload**: `{ type: "ASK_SLM_TOS", tosText: string, lang: string }`
- **Response**: `{ success: boolean, data?: object, error?: string }`

### ASK_SLM_TOS_URL
Fetch and analyze TOS from a URL using the SLM engine.
- **From**: popup
- **Payload**: `{ type: "ASK_SLM_TOS_URL", url: string, lang: string }`
- **Response**: same as ASK_SLM_TOS

### SLM_PROGRESS
Progress updates from the SLM engine during model loading/inference.
- **From**: offscreen document
- **Payload**: `{ type: "SLM_PROGRESS", progress: string }`
- **Relayed to**: active tab content script

---

## Email Aliases

### CREATE_ALIAS_AND_ENTRY
Create an email alias and a corresponding vault entry (premium feature).
- **Payload**: `{ type: "CREATE_ALIAS_AND_ENTRY", data: { pageUrl, siteName } }`
- **Response**: `{ ok: boolean, alias: string, password: string }` or `{ ok: false, error: string }`

---

## Smart Account / Legacy

### GET_SA_ADDRESS
Get the Smart Account address.
- **Payload**: `{ type: "GET_SA_ADDRESS" }`
- **Response**: `{ address: string | null }`

### CONNECT_EXTENSION_FROM_WEBAPP
Unlock from the web app (relays to `UNLOCK_FROM_IPFS`).
- **Payload**: `{ type: "CONNECT_EXTENSION_FROM_WEBAPP", password: string }`

### LEGACY_REGISTER
Register a legacy inheritance contract (on-chain).
- **Payload**: `{ type: "LEGACY_REGISTER", delayDays, graceDays, beneficiaryAddresses, envelopeCid }`
- **Response**: `{ ok: boolean, txHash: string }`

### LEGACY_REVOKE
Revoke a legacy inheritance contract.
- **Response**: `{ ok: boolean, txHash: string }`

### LEGACY_HEARTBEAT
Send a heartbeat to the legacy contract (proves the owner is alive).
- **Response**: `{ ok: boolean, txHash: string }`

---

## Utility Messages

### WC_PING
Heartbeat check.
- **Response**: `{ pong: true }`

### RELOAD_IPFS_GATEWAYS
Reload the IPFS gateway list.
- **Response**: `{ ok: true }`

### DELEGATION_DONE
Broadcast (not request) — sent by background after delegation creation.
- **Payload**: `{ type: "DELEGATION_DONE", ok: boolean, expiryTimestamp?: number }`

### VAULT_DECRYPT_RESULT
Broadcast from web app after decryption (via postMessage bridge).
- **Payload**: `{ type: "VAULT_DECRYPT_RESULT", entries, folders?, error? }`
- **Side effect**: updates session vault state