












import { logger } from "@vaultkeepr/logger";
import { VaultKeepRRoot, getRootTagName } from "./VaultKeepRRoot";
import { VaultKeepRControl, getControlTagName } from "./VaultKeepRControl";

const STASH_KEY = "__vkElementTagNames__";

interface TagStash {
  root: string;
  control: string;
}

function getStash(): TagStash {







  let doc: HTMLElement | null = null;
  try {
    doc = typeof document !== "undefined" && document.documentElement || null;
  } catch {
    doc = null;
  }
  if (doc) {
    const existing = (doc as unknown as Record<string, unknown>)[STASH_KEY] as
    TagStash |
    undefined;
    if (existing) return existing;
  } else {
    const globalStash = (globalThis as unknown as Record<string, unknown>)[STASH_KEY] as
    TagStash |
    undefined;
    if (globalStash) return globalStash;
  }
  const fresh: TagStash = {
    root: getRootTagName(),
    control: getControlTagName()
  };
  if (doc) {
    (doc as unknown as Record<string, unknown>)[STASH_KEY] = fresh;
  } else {
    (globalThis as unknown as Record<string, unknown>)[STASH_KEY] = fresh;
  }
  return fresh;
}





export function registerCustomElements(): TagStash {
  const stash = getStash();



  const ce = (() => {
    try {
      return typeof customElements !== "undefined" ? customElements : null;
    } catch {
      return null;
    }
  })();
  if (!ce) {
    return stash;
  }







  try {
    if (!ce.get(stash.root)) {
      try {
        ce.define(stash.root, VaultKeepRRoot);
      } catch (e) {
        if (typeof console !== "undefined") {
          logger.warn(
            "[VaultKeepR] Failed to register VaultKeepRRoot:",
            e instanceof Error ? e.message : e
          );
        }
      }
    }
  } catch (e) {
    if (typeof console !== "undefined") {
      logger.warn(
        "[VaultKeepR] customElements.get(root) failed:",
        e instanceof Error ? e.message : e
      );
    }
  }
  try {
    if (!ce.get(stash.control)) {
      try {
        ce.define(stash.control, VaultKeepRControl);
      } catch (e) {
        if (typeof console !== "undefined") {
          logger.warn(
            "[VaultKeepR] Failed to register VaultKeepRControl:",
            e instanceof Error ? e.message : e
          );
        }
      }
    }
  } catch (e) {
    if (typeof console !== "undefined") {
      logger.warn(
        "[VaultKeepR] customElements.get(control) failed:",
        e instanceof Error ? e.message : e
      );
    }
  }
  return stash;
}


export function getTagNames(): TagStash {
  return getStash();
}