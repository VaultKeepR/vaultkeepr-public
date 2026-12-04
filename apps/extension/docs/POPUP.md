# VaultKeepR Extension — Popup (React App)

## Overview

The popup is a React 19 single-page application built with Vite. It's the main user interface for the extension, displayed when the user clicks the VaultKeepR toolbar icon.

### Entry Point

```
popup.html → main.tsx → App.tsx
```

React tree:
```
<StrictMode>
  <ErrorBoundary>
    <LocaleProvider>
      <App />
    </LocaleProvider>
  </ErrorBoundary>
</StrictMode>
```

### Core Context Providers

| Provider | File | Purpose |
|---|---|---|
| `LocaleProvider` | `context/LocaleContext.tsx` | i18n support (EN/FR), stores in `vaultkeeper_locale` |
| `VaultProvider` | `context/VaultContext.tsx` | Vault state management (entries, lock state, CRUD) |
| `DemoProvider` | `context/DemoContext.tsx` | Demo mode — simulates vault without real IPFS sync |
| `AutosaveQrProvider` | `context/AutosaveQrContext.tsx` | Autosave delegation QR code state |

### View Structure

```
App.tsx
  ├── LockedView (vault locked / not created)
  │     ├── CreateVaultScreen (master password + optional passkey)
  │     ├── UnlockScreen (master password input)
  │     └── TourOverlay (onboarding)
  │
  └── UnlockedLayout (vault unlocked)
        ├── Header (search, add, tools, settings)
        ├── ListPane (entry list with groups, search, sort)
        ├── DetailPane (entry detail/edit)
        ├── BottomTabBar (navigation)
        └── Additional panels (slides/sheets):
              ├── GeneratorPanel
              ├── TOTPPanel
              ├── VaultPanel (IPFS sync)
              ├── ToolsPanel
              ├── SettingsView
              ├── DAppsPanel
              ├── AliasPanel
              ├── PasswordHealthPanel
              ├── BreachScannerPanel
              ├── LegacyPanel (inheritance)
              ├── CloudPanel
              ├── SecureDocumentsPanel
              ├── WalletConnectPanel (deprecated)
              ├── QuickSharePanel
              └── ...
```

### Custom Hooks (15 total)

| Hook | File | Purpose |
|---|---|---|
| `useChromeSession` | `hooks/useChromeSession.ts` | Monitors chrome.storage.session changes for vault state |
| `useCurrentTabUrl` | `hooks/useCurrentTabUrl.ts` | Gets the active tab's URL for context-aware fill |
| `useVaultEntries` | `hooks/useVaultEntries.ts` | Fetches and caches vault entries from background |
| `useVaultNavigation` | `hooks/useVaultNavigation.ts` | View routing state within the popup |
| `useIpfsSave` | `hooks/useIpfsSave.ts` | IPFS upload/sync operations |
| `useWalletConnect` | `hooks/useWalletConnect.ts` | (Deprecated) WalletConnect session management |
| `useSmartAccount` | `hooks/useSmartAccount.ts` | Smart Account operations (legacy inheritance) |
| `useAlias` | `hooks/useAlias.ts` | Email alias creation API |
| `useAutosaveDelegation` | `hooks/useAutosaveDelegation.ts` | Autosave delegation status |
| `useDAppTracker` | `hooks/useDAppTracker.ts` | dApp visit history |
| `usePremium` | `hooks/usePremium.ts` | Premium subscription state |
| `usePwnedPasswordCheck` | `hooks/usePwnedPasswordCheck.ts` | HaveIBeenPwned API check |
| `useDebounce` | `hooks/useDebounce.ts` | Generic debounce utility |
| `useFocusTrap` | `hooks/useFocusTrap.ts` | Focus trapping for modals/overlays |

### Library Modules (23 total)

| Module | Purpose |
|---|---|
| `chromeMessaging.ts` | Typed wrapper for `chrome.runtime.sendMessage` |
| `vault.ts` | Vault CRUD operations (save, update, delete, lock, unlock) |
| `entries.ts` | Entry filtering, matching, merge utilities |
| `password.ts` | Password generation, strength estimation (zxcvbn) |
| `cards.ts` | Credit card data management |
| `format.ts` | Formatters (dates, URLs, TOTP, file sizes) |
| `tags.ts` | Auto-tagging and tag-filtering logic |
| `tag-colors.ts` | Color mapping for tags |
| `smartAccount.ts` | Smart Account operations |
| `premium.ts` | Premium status checks |
| `aliasApi.ts` | Email alias API calls |
| `cloudStorage.ts` | Cloud vault file management |
| `documentStorage.ts` | Secure document storage via IPFS |
| `fragmentStorage.ts` | Shamir fragment storage |
| `importExport.ts` | CSV/JSON vault import/export |
| `approvalScanner.ts` | Token approval scanner (Ethereum) |
| `attestationService.ts` | Premium attestation verification |
| `demo.ts` | Demo mode data generation |
| `serialize.ts` | Data serialization helpers |
| `secureClipboard.ts` | Timed clipboard operations |
| `generatedPasswordHistory.ts` | Generated password history |
| `uiHelpers.ts` | UI utility functions |
| `sanitizeSvg.ts` | SVG sanitization (utils/) |

### Styling

- `index.css` — base styles
- `styles/ui-redesign.css` — main UI theme (dark theme, components)
- `styles/ui-enhancements.css` — additional UI enhancements

The UI uses inline styles extensively in components (dynamic theming), supplemented by CSS files for layout and animations.

---

## Communication Pattern

The popup communicates with the background exclusively through `chrome.runtime.sendMessage()` using the typed message protocol defined in [MESSAGE_PROTOCOL.md](MESSAGE_PROTOCOL.md). The `chromeMessaging.ts` lib module wraps this with proper error handling and type safety.

For state that changes outside the popup (e.g., vault lock/unlock, sync completion), the popup relies on `chrome.storage.session.onChanged` listeners registered by `useChromeSession`.