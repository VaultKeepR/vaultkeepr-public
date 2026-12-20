

declare const __BUILD_SHA__: string;

interface Window {
  ethereum?: {
    request: (args: {method: string;params?: unknown[];}) => Promise<unknown>;
  };
  VaultKeeper?: {
    unlock: (password: string, cid: string, options?: {getSignature?: () => Promise<{signature: string;address: string;}>;}) => Promise<{entries: Array<{url?: string;username?: string;password?: string;}>;}>;
  };
}

interface HTMLElement {
  _vkAutoCloseTimer?: ReturnType<typeof setTimeout> | null;
  _vkCleanupResize?: () => void;
}