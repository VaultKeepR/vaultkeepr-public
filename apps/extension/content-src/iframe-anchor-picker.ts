










































export const P4_MIN_WIDTH = 200;


export const P4_MIN_HEIGHT = 50;





const SSO_PROVIDER_RE =
/auth0\.com|okta\.com|login\.microsoftonline|accounts\.google|cognito|firebase|onelogin|pingidentity|jumpcloud|duo\.com|secure\.workato|bitium|centrify|lastpass\.com\/login|1password\.com\/signin/i;











const GENERIC_LOGIN_URL_RE =
/(\/|\.)(login|signin|sign-in|log-in|sso|authenticate|auth\/|connexion|session|account\/login|user\/login|saml\/|oauth\/|oidc\/)/i;







const LOGIN_NAME_TITLE_RE =
/(sign[\s_-]?in|signin|log[\s_-]?in|login|authenticate|authentication|connexion|anmelden|identif|user[\s_-]?account|user[\s_-]?login|account[\s_-]?login)/i;







const IFRAME_BLACKLIST_RE = new RegExp(
  [

  "googletagmanager\\.com",
  "googlesyndication\\.com",
  "googleadservices\\.com",
  "doubleclick\\.net",
  "amazon-adsystem\\.com",
  "adservice\\.google",
  "adnxs\\.com",
  "adsrvr\\.org",
  "criteo\\.com",
  "outbrain\\.com",
  "taboola\\.com",
  "media\\.net",
  "adsymptotic\\.com",
  "adform\\.net",
  "rubiconproject\\.com",
  "pubmatic\\.com",
  "openx\\.net",
  "casalemedia\\.com",
  "yieldmo\\.com",
  "sovrn\\.com",
  "sharethrough\\.com",
  "smartadserver\\.com",

  "hotjar\\.com",
  "mixpanel\\.com",
  "segment\\.io",
  "segment\\.com",
  "amplitude\\.com",
  "fullstory\\.com",
  "logrocket\\.com",
  "mouseflow\\.com",
  "clarity\\.ms",
  "plausible\\.io",
  "matomo\\.cloud",

  "intercom\\.io",
  "intercom\\.com",
  "intercom\\.cdn",
  "crisp\\.chat",
  "zendesk\\.com",
  "drift\\.com",
  "hubspot\\.com",
  "tawk\\.to",
  "tidio\\.com",
  "livechat\\.com",
  "olark\\.com",
  "purechat\\.com",
  "freshchat\\.com",

  "onetrust\\.com",
  "cookielaw\\.org",
  "cookiebot\\.com",
  "trustarc\\.com",
  "consensu\\.org",
  "iubenda\\.com",
  "termly\\.io",

  "youtube\\.com\\/embed",
  "youtube-nocookie\\.com",
  "vimeo\\.com\\/video",
  "player\\.vimeo\\.com",
  "wistia\\.com",
  "facebook\\.com\\/plugins",
  "twitter\\.com\\/widgets",
  "linkedin\\.com\\/embed",
  "instagram\\.com\\/embed",
  "platform\\.twitter\\.com",

  "google\\.com\\/recaptcha",
  "recaptcha\\.net",
  "hcaptcha\\.com",
  "challenges\\.cloudflare\\.com"].
  join("|"),
  "i"
);



import { recordIframePicked, recordIframeSkippedBlacklist } from "./v3/detection/telemetry";

export interface IframeAnchorPickerInput {

  iframes: HTMLIFrameElement[];





  frameUrl: string | undefined;
}















export function pickIframeAnchor(
input: IframeAnchorPickerInput)
: HTMLIFrameElement | null {
  const { iframes, frameUrl } = input;



  const _blacklistedCount = iframes.length - iframes.filter((f) => !isHardRejected(f)).length;
  if (_blacklistedCount > 0) {
    for (let i = 0; i < _blacklistedCount; i++) {
      recordIframeSkippedBlacklist();
    }
  }






  const candidates = iframes.filter((iframe) => !isHardRejected(iframe));


  if (frameUrl) {
    const target = frameUrl.toLowerCase();
    for (const iframe of candidates) {
      const src = (iframe.src || "").toLowerCase();
      if (src && (src === target || target.startsWith(src))) {
        recordIframePicked();
        return iframe;
      }
    }
  }


  for (const iframe of candidates) {
    const src = (iframe.src || "").toLowerCase();
    if (src && SSO_PROVIDER_RE.test(src)) {
      recordIframePicked();
      return iframe;
    }
  }


  for (const iframe of candidates) {
    const src = (iframe.src || "").toLowerCase();
    if (src && GENERIC_LOGIN_URL_RE.test(src)) {
      recordIframePicked();
      return iframe;
    }
  }


  for (const iframe of candidates) {
    if (isLoginIframeByNameAndSize(iframe)) {
      recordIframePicked();
      return iframe;
    }
  }


  return null;
}







function isHardRejected(iframe: HTMLIFrameElement): boolean {
  const src = (iframe.src || "").toLowerCase();
  if (!src) return true;
  if (src === "about:blank" || src.startsWith("javascript:")) return true;
  if (IFRAME_BLACKLIST_RE.test(src)) return true;
  return false;
}










export function isLoginIframeByNameAndSize(iframe: HTMLIFrameElement): boolean {

  const src = (iframe.src || "").toLowerCase();
  if (!src) return false;
  if (IFRAME_BLACKLIST_RE.test(src)) return false;
  if (src === "about:blank" || src.startsWith("javascript:")) return false;


  const name = (iframe.name || "").toLowerCase();
  const title = (iframe.title || iframe.getAttribute("title") || "").toLowerCase();
  const ariaLabel = (iframe.getAttribute("aria-label") || "").toLowerCase();
  const nameOrTitle = `${name} ${title} ${ariaLabel}`;
  if (!LOGIN_NAME_TITLE_RE.test(nameOrTitle)) return false;


  let rect: DOMRect;
  try {
    rect = iframe.getBoundingClientRect();
  } catch {
    return false;
  }
  if (rect.width < P4_MIN_WIDTH || rect.height < P4_MIN_HEIGHT) return false;

  return true;
}


export function isBlacklistedIframe(iframe: HTMLIFrameElement): boolean {
  const src = (iframe.src || "").toLowerCase();
  if (!src) return false;
  return IFRAME_BLACKLIST_RE.test(src);
}


export function hasLoginNameOrTitle(iframe: HTMLIFrameElement): boolean {
  const name = (iframe.name || "").toLowerCase();
  const title = (iframe.title || iframe.getAttribute("title") || "").toLowerCase();
  const ariaLabel = (iframe.getAttribute("aria-label") || "").toLowerCase();
  return LOGIN_NAME_TITLE_RE.test(`${name} ${title} ${ariaLabel}`);
}