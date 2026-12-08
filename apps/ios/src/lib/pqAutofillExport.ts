import { addEntry, createEmptyVault } from "@vaultkeepr/core";

import { exportCredentialsToAutofill } from "../storage/autofillStorage";

/**
 * Dev-only publication of one disposable test entry to the iOS autofill store.
 *
 * Kept out of `pqSelfTest.ts` on purpose: the self-test scenario must stay a
 * pure in-memory computation, and this write is the only part of the post-
 * quantum tooling that touches a shared store. The operator asks for it with a
 * separate button, after reading what it does.
 *
 * What it writes: one credential identity (service, user, the disposable
 * password, no TOTP) into the app group the Credential Provider reads. The
 * native side replaces the whole list, so this replaces the entries of the real
 * vault for as long as they are not written again. The app writes them again on
 * the next sync or IPFS load of the real vault (`exportCredentialsToAutofill`
 * callers), which is the way back; there is no read API to save and restore the
 * previous list from JavaScript.
 *
 * Release builds refuse it: the credential provider is never touched by a
 * production binary through this path.
 */

declare const __DEV__: boolean | undefined;

/** The one entry this export publishes. Nothing else, no real data. */
export const PQ_AUTOFILL_TEST_ENTRY = {
  title: "PQ self-test",
  url: "https://self-test.vaultkeepr.xyz",
  username: "pq-selftest-user",
  password: "pq-selftest-disposable-password"
} as const;

export interface PqAutofillExportResult {
  /** Identities handed to the native store: the test credential, nothing else. */
  identities: number;
}

function inDevBuild(): boolean {
  return typeof __DEV__ === "boolean" && __DEV__;
}

/**
 * Replaces the autofill identities with a single disposable test entry.
 * Development builds only.
 */
export async function exportPqTestCredentials(): Promise<PqAutofillExportResult> {
  if (!inDevBuild()) {
    throw new Error("The autofill export only runs in a development build");
  }

  let vault = createEmptyVault();
  vault = addEntry(vault, {
    title: PQ_AUTOFILL_TEST_ENTRY.title,
    url: PQ_AUTOFILL_TEST_ENTRY.url,
    username: PQ_AUTOFILL_TEST_ENTRY.username,
    password: PQ_AUTOFILL_TEST_ENTRY.password
  });

  await exportCredentialsToAutofill(vault);
  return { identities: 1 };
}
