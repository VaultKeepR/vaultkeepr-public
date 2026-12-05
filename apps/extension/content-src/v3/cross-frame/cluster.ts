



























import { isNullOriginFrame } from "../detection/visibility";
import { hostMatches, hostMatchesAny, parseFrameUrl } from "../detection/host-match";


/**
 * Payment providers are identified on the parsed hostname, never on a raw URL
 * substring: /stripe\.com/ also matched `notstripe.com`, which CodeQL reports
 * as js/regex/missing-regexp-anchor. `hostMatches` compares the host itself or
 * a subdomain of it, on a label boundary.
 */
const PAYMENT_HOSTS = [
"stripe.com",
"braintreepayments.com",
"adyen.com",
"pay.amazon.com"] as
const;

/** Providers that only serve their payment frame from a dedicated sub-path. */
const PAYMENT_HOST_PATHS: ReadonlyArray<{host: string;pathPrefix: string;}> = [
{ host: "checkout.com", pathPrefix: "/frames" }];

/**
 * Markers carried by the frame `id`/`name`. Those attributes are free text,
 * not URLs, so they stay plain lower-case substring checks.
 */
const PAYMENT_TEXT_MARKERS = ["__privatestripeframe", "braintree-hosted-field"] as const;

const IGNORE_HOSTS = [
"doubleclick.net",
"hotjar.com",
"googletagmanager.com",
"googlesyndication.com",
"googleadservices.com"] as
const;

const IGNORE_TEXT_MARKERS = ["google_ads", "googleads", "doubleclick", "hotjar"] as const;

function isPaymentFrame(host: string, path: string, text: string): boolean {
  if (hostMatchesAny(host, PAYMENT_HOSTS)) return true;
  if (
  PAYMENT_HOST_PATHS.some(
    (entry) => hostMatches(host, entry.host) && path.startsWith(entry.pathPrefix)
  ))
  {
    return true;
  }
  if (hostMatches(host, "shopify.com") && (path.includes("payment") || text.includes("payment"))) {
    return true;
  }
  if (host.includes("amazon") && host.includes("pay")) return true;
  return PAYMENT_TEXT_MARKERS.some((marker) => text.includes(marker));
}

function isIgnoredFrame(host: string, path: string, text: string): boolean {
  if (hostMatchesAny(host, IGNORE_HOSTS)) return true;
  if (host.split(".").some((label) => label.includes("google") && label.includes("ads"))) {
    return true;
  }
  if (hostMatches(host, "facebook.com") && path.startsWith("/plugins")) return true;
  if (hostMatches(host, "twitter.com") && path.startsWith("/widgets")) return true;
  return IGNORE_TEXT_MARKERS.some((marker) => text.includes(marker));
}


export type ClusterFieldType =
"CARD_NUMBER" |
"CARD_EXP" |
"CARD_CSC" |
"CARD_HOLDER" |
"CARD_BRAND" |
"CARD_POSTAL" |
"EMAIL" |
"OTHER";

export interface ClusterableField {
  type: ClusterFieldType;

  attributeHash: string;

  rect?: {top: number;left: number;width: number;height: number;};
}

export interface ClusterableFrame {

  frame: HTMLIFrameElement;

  url: string;

  isPrimary: boolean;

  width: number;
  height: number;

  frameAttributes: Record<string, string>;


  fields?: ClusterableField[];
}

export interface CrossFrameCluster {

  frames: ClusterableFrame[];

  formType: "CREDIT_CARD" | "UNKNOWN";

  assembledAt: number;
}


const MIN_FRAME_SIZE = 50;







export function getClusterables(root: Document | ShadowRoot = document): ClusterableFrame[] {
  const items: ClusterableFrame[] = [];
  const iframes = root.querySelectorAll<HTMLIFrameElement>("iframe");
  for (const frame of iframes) {
    if (isNegligableFrameRect(frame.offsetWidth, frame.offsetHeight)) {
      continue;
    }
    const src = frame.src || frame.getAttribute("src") || "";
    const name = frame.name || frame.getAttribute("name") || "";
    const parsed = parseFrameUrl(src, location.href);
    const text = `${name} ${frame.id || ""}`.toLowerCase();
    if (isIgnoredFrame(parsed.host, parsed.path, text)) {
      continue;
    }
    if (!isPaymentFrame(parsed.host, parsed.path, text)) continue;
    items.push({
      frame,
      url: src,
      isPrimary: items.length === 0,
      width: frame.offsetWidth,
      height: frame.offsetHeight,
      frameAttributes: collectFrameAttributes(frame)
    });
  }
  return items;
}


export function isNegligableFrameRect(width: number, height: number): boolean {
  return width < MIN_FRAME_SIZE || height < MIN_FRAME_SIZE;
}


function collectFrameAttributes(frame: HTMLIFrameElement): Record<string, string> {
  const attrs: Record<string, string> = {};


  for (const name of frame.getAttributeNames()) {
    if (
    name === "src" ||
    name === "name" ||
    name === "title" ||
    name === "id" ||
    name.startsWith("data-vk-") ||
    name.startsWith("data-private-"))
    {
      attrs[name] = frame.getAttribute(name) || "";
    }
  }
  return attrs;
}






export const VK_CLUSTER_REQUEST = "VK_CLUSTER_REQUEST";
export const VK_CLUSTER_RESPONSE = "VK_CLUSTER_RESPONSE";











export function requestClusterFromFrame(
frame: HTMLIFrameElement,
timeoutMs = 500)
: Promise<ClusterableField[] | null> {
  return new Promise((resolve) => {
    const origin = (() => {
      try {
        return new URL(frame.src, location.href).origin;
      } catch {
        return "*";
      }
    })();
    const handler = (e: MessageEvent) => {
      if (origin !== "*" && e.origin !== origin) return;
      if (!e.data || typeof e.data !== "object") return;
      if (e.data.type !== VK_CLUSTER_RESPONSE) return;
      window.removeEventListener("message", handler);
      clearTimeout(timer);
      const fields = Array.isArray(e.data.fields) ? e.data.fields : [];
      resolve(fields as ClusterableField[]);
    };
    window.addEventListener("message", handler);
    const timer = setTimeout(() => {
      window.removeEventListener("message", handler);
      resolve(null);
    }, timeoutMs);



    try {
      frame.contentWindow?.postMessage(
        { type: VK_CLUSTER_REQUEST, origin: location.origin },
        origin
      );
    } catch (e) {



      window.removeEventListener("message", handler);
      clearTimeout(timer);
      resolve(null);
    }
  });
}






export function inferFieldType(el: HTMLElement | null | undefined): ClusterFieldType {
  if (!el) return "OTHER";


  let target: HTMLElement | null = el;
  while (target && target !== document.body) {
    if (
    target instanceof HTMLInputElement ||
    target instanceof HTMLSelectElement)
    {
      const tag = target;
      const ac = (tag.getAttribute("autocomplete") || "").toLowerCase();
      const id = (tag.id || "").toLowerCase();
      const name = (tag.getAttribute("name") || "").toLowerCase();
      const placeholder = (tag.getAttribute("placeholder") || "").toLowerCase();
      const ctx = `${ac} ${id} ${name} ${placeholder}`;
      if (/cc-?num|card.*number|creditcardnumber|card-number/i.test(ctx)) {
        return "CARD_NUMBER";
      }
      if (/cc-?exp|card.*expir|cc-exp/i.test(ctx)) {
        return "CARD_EXP";
      }
      if (/cc-?csc|cvv|csc|card.*security|card-code/i.test(ctx)) {
        return "CARD_CSC";
      }
      if (/cc-?name|card.*holder|name.*card/i.test(ctx)) {
        return "CARD_HOLDER";
      }
      if (/postal|zip|billing/i.test(ctx)) {
        return "CARD_POSTAL";
      }
      if (tag.type === "email") return "EMAIL";
      break;
    }
    target = target.parentElement;
  }
  return "OTHER";
}









export function attributeHash(el: HTMLElement): string {
  const parts = [
  el.getAttribute("autocomplete") || "",
  el.getAttribute("name") || "",
  el.id || "",
  el.getAttribute("placeholder") || ""];

  const str = parts.join("|");

  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = h * 0x01000193 >>> 0;
  }
  return h.toString(36);
}








export function reassembleClusters(
clusterables: ClusterableFrame[][])
: CrossFrameCluster[] {
  const byHash = new Map<string, CrossFrameCluster>();
  for (const group of clusterables) {
    for (const f of group) {
      const fields = f.fields || [];
      const isCard = fields.some(
        (fld) =>
        fld.type === "CARD_NUMBER" ||
        fld.type === "CARD_EXP" ||
        fld.type === "CARD_CSC"
      );
      const formType: CrossFrameCluster["formType"] = isCard ?
      "CREDIT_CARD" :
      "UNKNOWN";

      const key =
      fields[0]?.attributeHash || f.url || `frame-${Math.random()}`;
      const existing = byHash.get(key);
      if (existing) {
        existing.frames.push(f);
      } else {
        byHash.set(key, {
          frames: [f],
          formType,
          assembledAt: Date.now()
        });
      }
    }
  }
  return Array.from(byHash.values());
}





export { isNullOriginFrame };