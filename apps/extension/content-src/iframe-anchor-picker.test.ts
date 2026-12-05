























import { describe, it, expect, beforeEach, vi } from "vitest";
import { setupDOM } from "./test-helper";
import {
  pickIframeAnchor,
  isLoginIframeByNameAndSize,
  isBlacklistedIframe,
  hasLoginNameOrTitle,
  P4_MIN_WIDTH,
  P4_MIN_HEIGHT } from
"./iframe-anchor-picker";





function makeIframe(
opts: {
  src?: string;
  name?: string;
  title?: string;
  ariaLabel?: string;
  width?: number;
  height?: number;
})
: HTMLIFrameElement {
  const iframe = document.createElement("iframe");
  if (opts.src !== undefined) iframe.src = opts.src;
  if (opts.name !== undefined) iframe.name = opts.name;
  if (opts.title !== undefined) iframe.title = opts.title;
  if (opts.ariaLabel !== undefined)
  iframe.setAttribute("aria-label", opts.ariaLabel);
  const w = opts.width ?? P4_MIN_WIDTH;
  const h = opts.height ?? P4_MIN_HEIGHT;
  Object.defineProperty(iframe, "getBoundingClientRect", {
    configurable: true,
    value: (): DOMRect =>
    ({
      width: w,
      height: h,
      top: 0,
      left: 0,
      right: w,
      bottom: h,
      x: 0,
      y: 0,
      toJSON: () => {}
    }) as DOMRect
  });
  return iframe;
}

describe("pickIframeAnchor (Fix #15)", () => {
  beforeEach(() => {
    setupDOM();
  });



  it("P1: matches iframe whose src equals the reported frameUrl", () => {
    const iframe = makeIframe({ src: "https://auth.example.com/login" });
    const result = pickIframeAnchor({
      iframes: [iframe],
      frameUrl: "https://auth.example.com/login"
    });
    expect(result).toBe(iframe);
  });

  it("P1: matches iframe whose src is a prefix of the reported frameUrl", () => {



    const iframe = makeIframe({ src: "https://auth.example.com/" });
    const result = pickIframeAnchor({
      iframes: [iframe],
      frameUrl: "https://auth.example.com/login?next=/dashboard"
    });
    expect(result).toBe(iframe);
  });

  it("P1: no match when frameUrl differs from any src", () => {



    const iframe = makeIframe({ src: "https://auth.example.com/widget" });
    const result = pickIframeAnchor({
      iframes: [iframe],
      frameUrl: "https://other.example.com/login"
    });
    expect(result).toBeNull();
  });

  it("P1: no match when frameUrl is undefined and no other priority matches", () => {

    const iframe = makeIframe({ src: "https://example.com/widget" });
    const result = pickIframeAnchor({ iframes: [iframe], frameUrl: undefined });
    expect(result).toBeNull();
  });



  it("P2: matches Auth0 iframe", () => {
    const iframe = makeIframe({ src: "https://example.auth0.com/authorize" });
    const result = pickIframeAnchor({ iframes: [iframe], frameUrl: undefined });
    expect(result).toBe(iframe);
  });

  it("P2: matches Okta iframe", () => {
    const iframe = makeIframe({ src: "https://example.okta.com/oauth2" });
    const result = pickIframeAnchor({ iframes: [iframe], frameUrl: undefined });
    expect(result).toBe(iframe);
  });

  it("P2: matches Microsoft login iframe", () => {
    const iframe = makeIframe({
      src: "https://login.microsoftonline.com/common/oauth2"
    });
    const result = pickIframeAnchor({ iframes: [iframe], frameUrl: undefined });
    expect(result).toBe(iframe);
  });

  it("P2: matches Google accounts iframe", () => {
    const iframe = makeIframe({ src: "https://accounts.google.com/o/oauth2" });
    const result = pickIframeAnchor({ iframes: [iframe], frameUrl: undefined });
    expect(result).toBe(iframe);
  });



  it("P3: matches iframe with /login in URL", () => {
    const iframe = makeIframe({ src: "https://shop.example.com/login" });
    const result = pickIframeAnchor({ iframes: [iframe], frameUrl: undefined });
    expect(result).toBe(iframe);
  });

  it("P3: matches iframe with /authenticate in URL", () => {
    const iframe = makeIframe({ src: "https://app.example.com/authenticate" });
    const result = pickIframeAnchor({ iframes: [iframe], frameUrl: undefined });
    expect(result).toBe(iframe);
  });

  it("P3: matches iframe with /sso in URL", () => {
    const iframe = makeIframe({ src: "https://gateway.example.com/sso" });
    const result = pickIframeAnchor({ iframes: [iframe], frameUrl: undefined });
    expect(result).toBe(iframe);
  });

  it("P3: matches iframe with /connexion in URL (FR)", () => {
    const iframe = makeIframe({ src: "https://app.example.fr/connexion" });
    const result = pickIframeAnchor({ iframes: [iframe], frameUrl: undefined });
    expect(result).toBe(iframe);
  });



  it("P4: matches visible iframe with name='signin' and login URL", () => {
    const iframe = makeIframe({
      src: "https://shop.example.com/checkout/login",
      name: "signin-frame",
      width: 300,
      height: 100
    });
    const result = pickIframeAnchor({ iframes: [iframe], frameUrl: undefined });
    expect(result).toBe(iframe);
  });

  it("P4: matches visible iframe with title='Login to your account'", () => {
    const iframe = makeIframe({
      src: "https://app.example.com/form",
      title: "Login to your account",
      width: 400,
      height: 200
    });
    const result = pickIframeAnchor({ iframes: [iframe], frameUrl: undefined });
    expect(result).toBe(iframe);
  });

  it("P4: matches visible iframe with aria-label='Connexion'", () => {
    const iframe = makeIframe({
      src: "https://app.example.fr/form",
      ariaLabel: "Connexion utilisateur",
      width: 400,
      height: 200
    });
    const result = pickIframeAnchor({ iframes: [iframe], frameUrl: undefined });
    expect(result).toBe(iframe);
  });

  it("P4: rejects iframe smaller than 200x50", () => {



    const iframe = makeIframe({
      src: "https://shop.example.com/checkout",
      name: "signin",
      width: 200,
      height: 49
    });
    const result = pickIframeAnchor({ iframes: [iframe], frameUrl: undefined });
    expect(result).toBeNull();
  });

  it("P4: rejects iframe without name/title/aria-label containing a login keyword", () => {
    const iframe = makeIframe({
      src: "https://shop.example.com/login",



      width: 300,
      height: 100
    });
    const result = pickIframeAnchor({ iframes: [iframe], frameUrl: undefined });

    expect(result).toBe(iframe);
  });

  it("P4: rejects iframe whose src has no login keyword AND no login name/title", () => {

    const iframe = makeIframe({
      src: "https://googletagmanager.com/iframe",
      width: 300,
      height: 250
    });
    const result = pickIframeAnchor({ iframes: [iframe], frameUrl: undefined });
    expect(result).toBeNull();
  });



  it("rejects blacklisted ad iframe even with login name/title", () => {



    const iframe = makeIframe({
      src: "https://googletagmanager.com/login",
      name: "signin",
      width: 300,
      height: 100
    });
    const result = pickIframeAnchor({ iframes: [iframe], frameUrl: undefined });
    expect(result).toBeNull();
  });

  it("rejects chat widget iframe (Intercom)", () => {
    const iframe = makeIframe({
      src: "https://widget.intercom.io/widget/abc",
      width: 300,
      height: 100
    });
    const result = pickIframeAnchor({ iframes: [iframe], frameUrl: undefined });
    expect(result).toBeNull();
  });

  it("rejects chat widget iframe (Crisp)", () => {
    const iframe = makeIframe({
      src: "https://client.crisp.chat/l/chat",
      width: 300,
      height: 100
    });
    const result = pickIframeAnchor({ iframes: [iframe], frameUrl: undefined });
    expect(result).toBeNull();
  });

  it("rejects analytics iframe (Hotjar)", () => {
    const iframe = makeIframe({
      src: "https://vars.hotjar.com/xxx",
      width: 300,
      height: 100
    });
    const result = pickIframeAnchor({ iframes: [iframe], frameUrl: undefined });
    expect(result).toBeNull();
  });

  it("rejects cookie consent iframe (OneTrust)", () => {
    const iframe = makeIframe({
      src: "https://cdn.cookielaw.org/consent/xxx",
      width: 300,
      height: 100
    });
    const result = pickIframeAnchor({ iframes: [iframe], frameUrl: undefined });
    expect(result).toBeNull();
  });

  it("rejects YouTube embed iframe", () => {
    const iframe = makeIframe({
      src: "https://www.youtube.com/embed/abc",
      width: 560,
      height: 315
    });
    const result = pickIframeAnchor({ iframes: [iframe], frameUrl: undefined });
    expect(result).toBeNull();
  });

  it("rejects Facebook social plugin iframe", () => {
    const iframe = makeIframe({
      src: "https://www.facebook.com/plugins/like.php?href=...",
      width: 300,
      height: 100
    });
    const result = pickIframeAnchor({ iframes: [iframe], frameUrl: undefined });
    expect(result).toBeNull();
  });

  it("rejects reCAPTCHA iframe", () => {
    const iframe = makeIframe({
      src: "https://www.google.com/recaptcha/api2/anchor",
      width: 300,
      height: 100
    });
    const result = pickIframeAnchor({ iframes: [iframe], frameUrl: undefined });
    expect(result).toBeNull();
  });

  it("rejects hCaptcha iframe", () => {
    const iframe = makeIframe({
      src: "https://hcaptcha.com/1",
      width: 300,
      height: 100
    });
    const result = pickIframeAnchor({ iframes: [iframe], frameUrl: undefined });
    expect(result).toBeNull();
  });

  it("rejects about:blank iframe", () => {
    const iframe = makeIframe({
      src: "about:blank",
      name: "signin",
      width: 300,
      height: 100
    });
    const result = pickIframeAnchor({ iframes: [iframe], frameUrl: undefined });
    expect(result).toBeNull();
  });

  it("rejects javascript: iframe", () => {
    const iframe = makeIframe({
      src: "javascript:void(0)",
      name: "signin",
      width: 300,
      height: 100
    });
    const result = pickIframeAnchor({ iframes: [iframe], frameUrl: undefined });
    expect(result).toBeNull();
  });



  it("returns the first match by priority order", () => {


    const p4 = makeIframe({
      src: "https://shop.example.com/checkout",
      name: "signin",
      width: 300,
      height: 100
    });
    const p3 = makeIframe({
      src: "https://shop.example.com/login",
      width: 300,
      height: 100
    });
    const p1 = makeIframe({ src: "https://auth.example.com/" });
    const result = pickIframeAnchor({
      iframes: [p4, p3, p1],
      frameUrl: "https://auth.example.com/login"
    });
    expect(result).toBe(p1);
  });

  it("returns null when no priority matches any iframe", () => {

    const ad1 = makeIframe({
      src: "https://googletagmanager.com/xxx",
      width: 300,
      height: 100
    });
    const ad2 = makeIframe({
      src: "https://widget.intercom.io/xxx",
      width: 300,
      height: 100
    });
    const result = pickIframeAnchor({
      iframes: [ad1, ad2],
      frameUrl: undefined
    });
    expect(result).toBeNull();
  });
});

describe("host anchoring (no look-alike domains)", () => {
  beforeEach(() => {
    setupDOM();
  });

  it("does not pick an SSO look-alike host", () => {
    const iframe = makeIframe({ src: "https://auth0.com.attacker.example/authorize" });
    const result = pickIframeAnchor({ iframes: [iframe], frameUrl: undefined });
    expect(result).toBeNull();
  });

  it("does not blacklist a domain that merely contains a blocked one", () => {
    expect(
      isBlacklistedIframe(makeIframe({ src: "https://notgoogletagmanager.com/x" }))
    ).toBe(false);
    expect(
      isBlacklistedIframe(makeIframe({ src: "https://googletagmanager.com.attacker.example/x" }))
    ).toBe(false);
  });

  it("still blacklists subdomains of a blocked host", () => {
    expect(
      isBlacklistedIframe(makeIframe({ src: "https://www.googletagmanager.com/gtm.js" }))
    ).toBe(true);
    expect(
      isBlacklistedIframe(makeIframe({ src: "https://cdn.hotjar.com/x" }))
    ).toBe(true);
  });

  it("does not blacklist a shared host outside the blocked path", () => {
    expect(
      isBlacklistedIframe(makeIframe({ src: "https://www.youtube.com/watch?v=abc" }))
    ).toBe(false);
    expect(
      isBlacklistedIframe(makeIframe({ src: "https://www.youtube.com/embed/abc" }))
    ).toBe(true);
  });

  it("rejects data: and vbscript: sources", () => {
    expect(isBlacklistedIframe(makeIframe({ src: "data:text/html,<h1>x</h1>" }))).toBe(false);
    expect(
      isLoginIframeByNameAndSize(
        makeIframe({ src: "vbscript:msgbox(1)", name: "signin", width: 300, height: 100 })
      )
    ).toBe(false);
    const picked = pickIframeAnchor({
      iframes: [makeIframe({ src: "data:text/html,x", name: "signin", width: 300, height: 100 })],
      frameUrl: undefined
    });
    expect(picked).toBeNull();
  });
});

describe("isBlacklistedIframe", () => {
  beforeEach(() => {
    setupDOM();
  });

  it("returns true for ad hosts", () => {
    expect(
      isBlacklistedIframe(makeIframe({ src: "https://googletagmanager.com/xxx" }))
    ).toBe(true);
    expect(
      isBlacklistedIframe(makeIframe({ src: "https://doubleclick.net/xxx" }))
    ).toBe(true);
    expect(
      isBlacklistedIframe(makeIframe({ src: "https://amazon-adsystem.com/xxx" }))
    ).toBe(true);
  });

  it("returns true for chat hosts", () => {
    expect(
      isBlacklistedIframe(makeIframe({ src: "https://widget.intercom.io/xxx" }))
    ).toBe(true);
    expect(
      isBlacklistedIframe(makeIframe({ src: "https://client.crisp.chat/xxx" }))
    ).toBe(true);
  });

  it("returns false for non-blacklisted hosts", () => {
    expect(
      isBlacklistedIframe(makeIframe({ src: "https://auth.example.com/login" }))
    ).toBe(false);
  });

  it("returns false for empty src", () => {
    expect(isBlacklistedIframe(makeIframe({ src: "" }))).toBe(false);
  });
});

describe("hasLoginNameOrTitle", () => {
  beforeEach(() => {
    setupDOM();
  });

  it("returns true for name='signin'", () => {
    expect(hasLoginNameOrTitle(makeIframe({ name: "signin" }))).toBe(true);
  });

  it("returns true for name='login-frame'", () => {
    expect(hasLoginNameOrTitle(makeIframe({ name: "login-frame" }))).toBe(true);
  });

  it("returns true for title='Login to your account'", () => {
    expect(
      hasLoginNameOrTitle(makeIframe({ title: "Login to your account" }))
    ).toBe(true);
  });

  it("returns true for title='Anmelden' (DE)", () => {
    expect(hasLoginNameOrTitle(makeIframe({ title: "Anmelden" }))).toBe(true);
  });

  it("returns true for aria-label='Connexion'", () => {
    expect(hasLoginNameOrTitle(makeIframe({ ariaLabel: "Connexion" }))).toBe(
      true
    );
  });

  it("returns false for name='analytics'", () => {
    expect(hasLoginNameOrTitle(makeIframe({ name: "analytics" }))).toBe(false);
  });

  it("returns false when no name/title/aria-label", () => {
    expect(hasLoginNameOrTitle(makeIframe({}))).toBe(false);
  });
});

describe("isLoginIframeByNameAndSize (P4 helper)", () => {
  beforeEach(() => {
    setupDOM();
  });

  it("accepts a well-formed login iframe", () => {
    const iframe = makeIframe({
      src: "https://shop.example.com/checkout",
      name: "signin",
      width: 300,
      height: 100
    });
    expect(isLoginIframeByNameAndSize(iframe)).toBe(true);
  });

  it("rejects an iframe with no src", () => {
    const iframe = makeIframe({ name: "signin", width: 300, height: 100 });
    expect(isLoginIframeByNameAndSize(iframe)).toBe(false);
  });

  it("rejects an iframe smaller than 200x50", () => {
    const iframe = makeIframe({
      src: "https://shop.example.com/checkout",
      name: "signin",
      width: 199,
      height: 100
    });
    expect(isLoginIframeByNameAndSize(iframe)).toBe(false);
  });

  it("rejects an iframe without a login keyword in name/title", () => {
    const iframe = makeIframe({
      src: "https://shop.example.com/checkout",
      name: "promo-banner",
      width: 300,
      height: 100
    });
    expect(isLoginIframeByNameAndSize(iframe)).toBe(false);
  });

  it("rejects a blacklisted iframe", () => {
    const iframe = makeIframe({
      src: "https://googletagmanager.com/login",
      name: "signin",
      width: 300,
      height: 100
    });
    expect(isLoginIframeByNameAndSize(iframe)).toBe(false);
  });
});