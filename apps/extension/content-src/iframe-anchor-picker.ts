import { hostMatches, hostMatchesAny, isHttpFrame, parseFrameUrl } from "./v3/detection/host-match";
import type { ParsedFrameUrl } from "./v3/detection/host-match";

export const P4_MIN_WIDTH = 200;


export const P4_MIN_HEIGHT = 50;





/**
 * URL heuristics below work on a parsed URL (`parseFrameUrl`), never on a raw
 * substring: /auth0\.com/ also matched `auth0.com.attacker.example`, which
 * CodeQL reports as js/regex/missing-regexp-anchor. Hosts are compared with
 * `hostMatches` (exact domain or subdomain, on a label boundary) and paths
 * with plain prefix / segment checks.
 */
const SSO_PROVIDER_HOSTS = [
  "auth0.com",
  "okta.com",
  "login.microsoftonline.com",
  "accounts.google.com",
  "amazoncognito.com",
  "firebaseapp.com",
  "onelogin.com",
  "pingidentity.com",
  "jumpcloud.com",
  "duo.com",
  "secure.workato.com",
  "bitium.com",
  "centrify.com"] as
const;

/** Hosts that announce their identity inside a first label ("cognito-idp", …). */
const SSO_PROVIDER_HOST_LABELS = ["cognito-idp", "firebase"] as const;

/** Providers that serve their login page from a fixed path of a shared host. */
const SSO_PROVIDER_HOST_PATHS: ReadonlyArray<{host: string;pathPrefix: string;}> = [
{ host: "lastpass.com", pathPrefix: "/login" },
{ host: "1password.com", pathPrefix: "/signin" }];


const LOGIN_NAME_TITLE_RE =
/(sign[\s_-]?in|signin|log[\s_-]?in|login|authenticate|authentication|connexion|anmelden|identif|user[\s_-]account|user[\s_-]login|account[\s_-]login)/i;

/** Path segments that mark a login page. */
const LOGIN_PATH_SEGMENTS: ReadonlySet<string> = new Set([
"login",
"signin",
"sign-in",
"log-in",
"sso",
"authenticate",
"connexion",
"session"] as
const);

/** Path prefixes that mark an authentication flow once followed by a segment. */
const LOGIN_PATH_PREFIXES: ReadonlySet<string> = new Set(["auth", "saml", "oauth", "oidc"]);

/** Ad, analytics, chat, consent and captcha hosts (full domain, or subdomain). */
const IFRAME_BLACKLIST_HOSTS = [
"googletagmanager.com",
"googlesyndication.com",
"googleadservices.com",
"doubleclick.net",
"amazon-adsystem.com",
"adservice.google",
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
"intercom.cdn",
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
"youtube-nocookie.com",
"player.vimeo.com",
"wistia.com",
"platform.twitter.com",
"recaptcha.net",
"hcaptcha.com",
"challenges.cloudflare.com"] as
const;

/** Embeds and widgets that are only ignored on their own path. */
const IFRAME_BLACKLIST_HOST_PATHS: ReadonlyArray<{host: string;pathPrefix: string;}> = [
{ host: "youtube.com", pathPrefix: "/embed" },
{ host: "vimeo.com", pathPrefix: "/video" },
{ host: "facebook.com", pathPrefix: "/plugins" },
{ host: "twitter.com", pathPrefix: "/widgets" },
{ host: "linkedin.com", pathPrefix: "/embed" },
{ host: "instagram.com", pathPrefix: "/embed" },
{ host: "google.com", pathPrefix: "/recaptcha" }];


import { recordIframePicked, recordIframeSkippedBlacklist } from "./v3/detection/telemetry";

export interface IframeAnchorPickerInput {

  iframes: HTMLIFrameElement[];





  frameUrl: string | undefined;
}















function isBlacklistedUrl(parsed: ParsedFrameUrl): boolean {
  if (!parsed.host) return false;
  if (hostMatchesAny(parsed.host, IFRAME_BLACKLIST_HOSTS)) return true;
  return IFRAME_BLACKLIST_HOST_PATHS.some(
    (entry) => hostMatches(parsed.host, entry.host) && parsed.path.startsWith(entry.pathPrefix)
  );
}

function isSsoProviderUrl(parsed: ParsedFrameUrl): boolean {
  if (!parsed.host) return false;
  if (hostMatchesAny(parsed.host, SSO_PROVIDER_HOSTS)) return true;
  if (
  parsed.host.split(".").some((label) => SSO_PROVIDER_HOST_LABELS.some((marker) => label.startsWith(marker))))
  {
    return true;
  }
  return SSO_PROVIDER_HOST_PATHS.some(
    (entry) => hostMatches(parsed.host, entry.host) && parsed.path.startsWith(entry.pathPrefix)
  );
}

function hasLoginPath(parsed: ParsedFrameUrl): boolean {
  if (!parsed.host) return false;
  const segments = parsed.path.split("/").filter(Boolean);
  for (let i = 0; i < segments.length; i++) {
    const segment = segments[i];
    if (LOGIN_PATH_SEGMENTS.has(segment)) return true;
    if (LOGIN_PATH_PREFIXES.has(segment) && i < segments.length - 1) return true;
  }
  // `login.example.com` announces itself through its first label.
  return LOGIN_PATH_SEGMENTS.has(parsed.host.split(".")[0]);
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
    const parsed = parseFrameUrl(iframe.src, location.href);
    if (isHttpFrame(parsed) && isSsoProviderUrl(parsed)) {
      recordIframePicked();
      return iframe;
    }
  }


  for (const iframe of candidates) {
    const parsed = parseFrameUrl(iframe.src, location.href);
    if (isHttpFrame(parsed) && hasLoginPath(parsed)) {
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
  const parsed = parseFrameUrl(iframe.src, location.href);
  // Only http(s) frames can host a login form: this also rejects
  // javascript:, data:, vbscript: and about:blank sources.
  if (!isHttpFrame(parsed)) return true;
  if (isBlacklistedUrl(parsed)) return true;
  return false;
}










export function isLoginIframeByNameAndSize(iframe: HTMLIFrameElement): boolean {

  const parsed = parseFrameUrl(iframe.src, location.href);
  if (!isHttpFrame(parsed)) return false;
  if (isBlacklistedUrl(parsed)) return false;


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
  const parsed = parseFrameUrl(iframe.src, location.href);
  if (!isHttpFrame(parsed)) return false;
  return isBlacklistedUrl(parsed);
}


export function hasLoginNameOrTitle(iframe: HTMLIFrameElement): boolean {
  const name = (iframe.name || "").toLowerCase();
  const title = (iframe.title || iframe.getAttribute("title") || "").toLowerCase();
  const ariaLabel = (iframe.getAttribute("aria-label") || "").toLowerCase();
  return LOGIN_NAME_TITLE_RE.test(`${name} ${title} ${ariaLabel}`);
}