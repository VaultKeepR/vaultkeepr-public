






















export function querySelectorAllDeep<T extends Element>(
selector: string,
root: Document | Element | ShadowRoot = document,
shouldAbort?: () => boolean)
: T[] {
  const results: T[] = [];


  try {
    const matches = root.querySelectorAll<T>(selector);
    for (const m of matches) results.push(m);
  } catch {}


  const walk = (node: Document | Element | ShadowRoot) => {


    if (shouldAbort?.()) return;

    if (node instanceof Element && node.shadowRoot) {
      try {
        const shadowMatches = node.shadowRoot.querySelectorAll<T>(selector);
        for (const m of shadowMatches) results.push(m);
      } catch {}

      walkChildren(node.shadowRoot);
    }
  };

  const walkChildren = (parent: Document | DocumentFragment | Element) => {
    const children = parent.querySelectorAll("*");
    for (const child of children) {
      if (shouldAbort?.()) return;
      walk(child);
    }
  };


  // A matched host used as the root has its own open shadow tree too.
  walk(root);
  walkChildren(root);


  return [...new Set(results)];
}














const _deepQueryCache = new Map<string, Element[]>();
let _deepQueryCacheGen = 0;
let _deepQueryMutationObserver: MutationObserver | null = null;

function invalidateDeepQueryCache(): void {
  _deepQueryCacheGen += 1;
  _deepQueryCache.clear();
}

// Test/eval harness only: drop cached deep-query results and the observer
// bound to a previous document before re-pointing globalThis.document at a
// new JSDOM. In production one content script = one document, so the cache
// keys never cross documents; a multi-document eval loop does.
export function resetDeepQueryCacheForTest(): void {
  invalidateDeepQueryCache();
  if (_deepQueryMutationObserver) {
    try { _deepQueryMutationObserver.disconnect(); } catch (_) {}
  }
  _deepQueryMutationObserver = null;
}

function ensureMutationObserver(): void {
  if (_deepQueryMutationObserver) return;
  if (typeof MutationObserver === "undefined") return;
  if (typeof document === "undefined") return;
  _deepQueryMutationObserver = new MutationObserver(() => {



    invalidateDeepQueryCache();
  });
  try {
    _deepQueryMutationObserver.observe(document.documentElement, {
      childList: true,
      subtree: true
    });
  } catch {

  }
}








export function querySelectorAllDeepCached<T extends Element>(
selector: string,
root: Document | Element = document)
: T[] {
  ensureMutationObserver();
  const cacheKey = `${_deepQueryCacheGen}|${selector}|${root === document ? "document" : "other"}`;
  const cached = _deepQueryCache.get(cacheKey);
  if (cached) {




    const live = cached.filter((el) => el.isConnected);
    if (live.length === cached.length) return live as T[];

    _deepQueryCache.set(cacheKey, live);
    return live as T[];
  }

  const results = querySelectorAllDeep<T>(selector, root);
  _deepQueryCache.set(cacheKey, results as unknown as Element[]);
  return results;
}


export function __resetDeepQueryCache(): void {
  invalidateDeepQueryCache();
  if (_deepQueryMutationObserver) {
    _deepQueryMutationObserver.disconnect();
    _deepQueryMutationObserver = null;
  }
}




export function closestDeep(el: Element, selector: string): Element | null {
  let current: Element | null = el;
  while (current) {
    if (current.matches(selector)) return current;

    if (current.parentNode instanceof ShadowRoot) {
      current = current.parentNode.host;
    } else {
      current = current.parentElement;
    }
  }
  return null;
}




export function getRootNode(el: Element): Document | ShadowRoot {
  return el.getRootNode() as Document | ShadowRoot;
}

const _groupNodeIds = new WeakMap<Node, number>();
let _nextGroupNodeId = 0;
function groupNodeId(node: Node): number {
  let id = _groupNodeIds.get(node);
  if (id === undefined) {
    id = ++_nextGroupNodeId;
    _groupNodeIds.set(node, id);
  }
  return id;
}

// An opaque, stable DOM-group key. Keep readable legacy prefixes, but never
// merge distinct forms/sections merely because their name/id/class matches.
export function getAutofillGroupKey(el: HTMLElement): string {
  const form = (el as HTMLInputElement | HTMLSelectElement).form || closestDeep(el, "form") as HTMLFormElement | null;
  const scope: Node = form || el.getRootNode();
  const scopeId = groupNodeId(scope);
  const formKey = form ? form.id || form.getAttribute("name") || `f${scopeId}` : "__nofrm__";
  const section = closestDeep(el, "section, fieldset, [role='group'], [role='region']") as HTMLElement | null;
  const sectionLabel = section ? section.id || section.getAttribute("aria-label") || section.className?.split(" ")[0] || "" : "";
  return `${formKey}::${sectionLabel}::dom-${scopeId}-${section ? groupNodeId(section) : 0}`;
}





export function observeDeep(
callback: MutationCallback,
options: MutationObserverInit = { childList: true, subtree: true })
: MutationObserver {



  const observedShadowRoots = new WeakSet<ShadowRoot>();
  const observer = new MutationObserver((mutations, obs) => {

    for (const mutation of mutations) {
      for (const node of mutation.addedNodes) {
        if (node instanceof Element && node.shadowRoot && !observedShadowRoots.has(node.shadowRoot)) {
          observedShadowRoots.add(node.shadowRoot);
          obs.observe(node.shadowRoot, options);
        }

        if (node instanceof Element) {
          const children = node.querySelectorAll("*");
          for (const child of children) {
            if (child.shadowRoot && !observedShadowRoots.has(child.shadowRoot)) {
              observedShadowRoots.add(child.shadowRoot);
              obs.observe(child.shadowRoot, options);
            }
          }
        }
      }
    }
    callback(mutations, obs);
  });

  observer.observe(document.body || document.documentElement, options);


  const allElements = document.querySelectorAll("*");
  for (const el of allElements) {
    if (el.shadowRoot) {
      observedShadowRoots.add(el.shadowRoot);
      observer.observe(el.shadowRoot, options);
    }
  }

  return observer;
}







export function hasClosedShadowRoots(): boolean {
  const allElements = document.querySelectorAll("*");
  for (const el of allElements) {
    if (el.shadowRoot === null && el.localName.includes("-")) {
      return true;
    }
  }
  return false;
}














let _closedShadowInjected = false;
export function queryClosedShadowRoots(selector: string): boolean {
  if (_closedShadowInjected) return false;
  _closedShadowInjected = true;

  try {
    const script = document.createElement("script");
    script.textContent = `
      (() => {
        const sel = ${JSON.stringify(selector)};
        const results = [];
        const walk = (root) => {
          try {
            const matches = root.querySelectorAll(sel);
            matches.forEach(el => {
              el.setAttribute('data-vk-closed-shadow', '1');
              results.push(el);
            });
          } catch(e) {}
          const all = root.querySelectorAll('*');
          all.forEach(el => {
            if (el.shadowRoot) walk(el.shadowRoot);
          });
        };
        walk(document);
        window.dispatchEvent(new CustomEvent('vk-closed-shadow-done', {
          detail: { count: results.length, selector: sel }
        }));
      })();
    `;
    document.documentElement.appendChild(script);
    script.remove();
    return true;
  } catch {
    return false;
  }
}






export function querySelectorAllDeepWithClosed<T extends Element>(
selector: string,
root: Document | Element = document,
closedShadowEnabled = false)
: T[] {
  const open = querySelectorAllDeep<T>(selector, root);
  if (open.length > 0 || !closedShadowEnabled) return open;

  const injected = queryClosedShadowRoots(selector);
  if (injected) {
    const marked = document.querySelectorAll<T>(`[data-vk-closed-shadow]`);
    if (marked.length > 0) {
      return Array.from(marked);
    }
  }
  return open;
}