/// <reference types="vite/client" />

/**
 * Build-time constant injected by `vite.config.ts`: true in a development
 * build (loaded unpacked), false in a packaged release. Dev-only panels gate on
 * it, so the release bundle drops their code entirely.
 */
declare const __DEV__: boolean;

/** Build-time git SHA injected by `vite.config.ts` (non-secret diagnostic). */
declare const __BUILD_SHA__: string;
