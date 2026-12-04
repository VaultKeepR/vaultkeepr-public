




















export interface VisibilityCheck {
  visible: boolean;
  reason?: "display-none" | "visibility-hidden" | "zero-size" | "detached" | "opacity-zero";
}








let _cachedRTL: boolean | null = null;
let _cachedDirAttr: string | null | undefined = undefined;

















export function isRTL(): boolean {
  if (typeof document === "undefined") return false;
  const root = document.documentElement;
  if (!root) return false;
  const dirAttr = root.getAttribute("dir");
  if (_cachedRTL !== null && _cachedDirAttr === dirAttr) {
    return _cachedRTL;
  }
  let rtl = false;
  if (dirAttr === "rtl") {
    rtl = true;
  } else if (typeof getComputedStyle === "function") {
    try {
      if (getComputedStyle(root).direction === "rtl") rtl = true;
    } catch {

    }
  }
  _cachedRTL = rtl;
  _cachedDirAttr = dirAttr;
  return rtl;
}


export function invalidateRTLCache(): void {
  _cachedRTL = null;
  _cachedDirAttr = undefined;
}














export function isEditorFrame(): boolean {
  if (typeof document === "undefined") return false;

  if (document.designMode === "on") return true;


  if (document.body?.isContentEditable === true) return true;



  try {
    if (document.querySelector(
      '[class*="editor" i], [id*="editor" i], [class*="composer" i], [id*="composer" i], [class*="wysiwyg" i], [class*="tinymce" i], [class*="ckeditor" i], [class*="prosemirror" i], [class*="monaco-editor" i], [class*="ql-editor" i]'
    )) {
      return true;
    }
  } catch {



  }
  return false;
}















export function isIgnorableFrame(): boolean {
  if (isNullOriginFrame()) return true;
  if (isEditorFrame()) return true;
  if (isSandboxedFrame()) return true;
  if (isAnalyticsFrame()) return true;
  return false;
}













export function isAnalyticsFrame(): boolean {
  if (typeof location === "undefined") return false;
  let host = "";
  try {
    host = location.hostname.toLowerCase();
  } catch {
    return false;
  }
  if (!host) return false;
  return ANALYTICS_FRAME_HOSTS.some((h) => host === h || host.endsWith("." + h));
}


const ANALYTICS_FRAME_HOSTS: string[] = [

"googletagmanager.com",
"googlesyndication.com",
"googleadservices.com",
"doubleclick.net",
"amazon-adsystem.com",
"adservice.google.com",
"adnxs.com",
"adsrvr.org",
"criteo.com",
"outbrain.com",
"taboola.com",
"media.net",
"adsymptotic.com",
"adform.net",
"rubiconproject.com",
"pubmatic.com",
"openx.net",
"casalemedia.com",
"yieldmo.com",
"sovrn.com",
"sharethrough.com",
"smartadserver.com",

"hotjar.com",
"mixpanel.com",
"segment.io",
"segment.com",
"amplitude.com",
"fullstory.com",
"logrocket.com",
"mouseflow.com",
"clarity.ms",
"plausible.io",
"matomo.cloud",

"intercom.io",
"intercom.com",
"crisp.chat",
"zendesk.com",
"drift.com",
"hubspot.com",
"tawk.to",
"tidio.com",
"livechat.com",
"olark.com",
"purechat.com",
"freshchat.com",

"onetrust.com",
"cookielaw.org",
"cookiebot.com",
"trustarc.com",
"consensu.org",
"iubenda.com",
"termly.io",

"recaptcha.net",
"hcaptcha.com",
"challenges.cloudflare.com"];








export function isNullOriginFrame(): boolean {
  if (typeof location === "undefined") return false;
  try {




    if (location.origin === "null") return true;
    if (location.protocol === "data:") return true;
    if (location.protocol === "about:") return true;
  } catch {


    return true;
  }
  return false;
}













export function isSandboxedFrame(): boolean {
  if (typeof window === "undefined") return false;
  try {
    void window.parent.document;
    return false;
  } catch {
    return true;
  }
}














export function parentElementAcrossShadow(el: Element): Element | null {
  if (el.parentElement) return el.parentElement;
  const root = el.getRootNode();
  return root.nodeType === Node.DOCUMENT_FRAGMENT_NODE ? (root as ShadowRoot).host || null : null;
}

// Text containers may legitimately have no own box (display:contents). Share
// presentation/ancestor checks with fields without imposing field geometry.
export function checkElementPresentation(el: Element | null | undefined): VisibilityCheck {
  if (!el || !el.isConnected) return { visible: false, reason: "detached" };
  let current: Element | null = el;
  let branch: Element | null = null;
  while (current) {
    if (current.getAttribute("aria-hidden") === "true" || current.hasAttribute("hidden") ||
        current.hasAttribute("inert") || (current as HTMLElement).inert === true) {
      return { visible: false, reason: "display-none" };
    }
    if (current !== el && current.tagName === "DETAILS" && !(current as HTMLDetailsElement).open) {
      const summary = Array.from(current.children).find((child) => child.tagName === "SUMMARY");
      if (!summary || branch !== summary) return { visible: false, reason: "display-none" };
    }
    if (typeof getComputedStyle === "function") {
      let style: CSSStyleDeclaration;
      try { style = getComputedStyle(current); }
      catch { return { visible: false, reason: "detached" }; }
      if (style.display === "none" || style.contentVisibility === "hidden") return { visible: false, reason: "display-none" };
      // Computed visibility on the field already reflects inheritance; unlike
      // opacity, a child is allowed to override an ancestor's visibility.
      if (current === el && (style.visibility === "hidden" || style.visibility === "collapse")) {
        return { visible: false, reason: "visibility-hidden" };
      }
      if (parseFloat(style.opacity) === 0) return { visible: false, reason: "opacity-zero" };
      if (style.clipPath && style.clipPath !== "none") {
        const cp = style.clipPath.toLowerCase();
        if (cp === "inset(100%)" || cp.includes("circle(0") || cp.includes("ellipse(0") ||
            cp.includes("polygon(0") || cp.includes("polygon(0px 0px")) return { visible: false, reason: "zero-size" };
      }
      if (style.transform && style.transform !== "none") {
        const transform = style.transform.toLowerCase();
        if (/scale\(0[^.]/.test(transform) || transform.includes("scale(0,0)") || transform.includes("scale(0, 0)")) {
          return { visible: false, reason: "zero-size" };
        }
        const translate = transform.match(/translate\(([^)]+)\)/);
        if (translate && translate[1].split(/[,\s]+/).map(parseFloat).some((value) => Number.isFinite(value) && Math.abs(value) > 9999)) {
          return { visible: false, reason: "zero-size" };
        }
      }
    }
    branch = current;
    current = parentElementAcrossShadow(current);
  }
  return { visible: true };
}

export function checkElementVisibility(el: HTMLElement | null | undefined): VisibilityCheck {
  const presentation = checkElementPresentation(el);
  if (!presentation.visible || !el) return presentation;
  try {
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) return { visible: false, reason: "zero-size" };
  } catch { return { visible: false, reason: "detached" }; }
  return { visible: true };
}