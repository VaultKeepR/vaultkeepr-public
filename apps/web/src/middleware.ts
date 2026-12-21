import { NextResponse, type NextRequest } from "next/server";
import { blogSlugFromPath } from "@/lib/blogTranslations";











function buildCsp(nonce: string): string {
  const isDev = process.env.NODE_ENV !== "production";
  const scriptSrc = isDev ?
  `script-src 'self' 'nonce-${nonce}' 'unsafe-eval'` :
  `script-src 'self' 'nonce-${nonce}' 'wasm-unsafe-eval'`;

  const directives = [
  "default-src 'self'",

  scriptSrc,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "img-src 'self' data: https: blob:",
  "font-src 'self' data: https://fonts.gstatic.com",
  "connect-src 'self' https: wss: blob:",
  "frame-src 'self' https:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'"];

  return directives.join("; ");
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const host = request.headers.get("host") ?? "";



  const apiHost = (process.env.NEXT_PUBLIC_API_HOSTNAME || "app.vaultkeepr.xyz").toLowerCase().trim();
  const vaultHost = (process.env.NEXT_PUBLIC_VAULT_HOSTNAME || "vault.vaultkeepr.xyz").toLowerCase().trim();
  const normalizedHost = host.toLowerCase();
  const landingOrigin = (process.env.NEXT_PUBLIC_LANDING_ORIGIN || "https://vaultkeepr.xyz").replace(/\/$/, "");
  const redirectStatus = request.method === "GET" || request.method === "HEAD" ? 301 : 308;

  if (normalizedHost === apiHost || normalizedHost === `www.${apiHost}`) {
    if (pathname !== "/api" && !pathname.startsWith("/api/")) {
      return new NextResponse("Not found", {
        status: 404,
        headers: { "Content-Type": "text/plain; charset=utf-8", "X-Robots-Tag": "noindex, nofollow" },
      });
    }
  }

  if (normalizedHost === vaultHost || normalizedHost === `www.${vaultHost}`) {
    const isVaultApp =
    pathname === "/" ||
    pathname === "/vault" ||
    pathname.startsWith("/vault/") ||
    pathname === "/api" ||
    pathname.startsWith("/api/");
    if (!isVaultApp) {
      return NextResponse.redirect(`${landingOrigin}${pathname}${request.nextUrl.search}`, redirectStatus);
    }
  }





  const isSecretSubdomain =
  host.startsWith("secret.") ||
  host === "secret.vaultkeepr.xyz" ||
  host === "secret.localhost:3000";

  if (isSecretSubdomain) {
    const url = request.nextUrl.clone();

    if (!pathname.startsWith("/share") && !pathname.startsWith("/api")) {
      url.pathname = pathname === "/" ? "/share" : `/share${pathname}`;
      return NextResponse.rewrite(url);
    }

  }




  const isCloudSubdomain =
  host.startsWith("cloud.") ||
  host === "cloud.vaultkeepr.xyz" ||
  host === "cloud.localhost:3000";

  if (isCloudSubdomain) {
    const url = request.nextUrl.clone();


    if (!pathname.startsWith("/s") && !pathname.startsWith("/api")) {
      url.pathname = pathname === "/" ? "/s" : `/s${pathname}`;
      return NextResponse.rewrite(url);
    }

  }




  const isVaultSubdomain =
  host.startsWith("vault.") ||
  host === "vault.vaultkeepr.xyz" ||
  host === "vault.localhost:3000";

  if (isVaultSubdomain && pathname === "/") {
    const url = request.nextUrl.clone();
    url.pathname = "/vault";
    return NextResponse.rewrite(url);
  }




  const isConsoleSubdomain = host.startsWith("console.");

  if (isConsoleSubdomain) {
    const url = request.nextUrl.clone();
    if (!pathname.startsWith("/console") && !pathname.startsWith("/api")) {
      url.pathname = pathname === "/" ? "/console" : `/console${pathname}`;
      return NextResponse.rewrite(url);
    }

  }




  const isAdminSubdomain = host.startsWith("admin.");

  if (isAdminSubdomain) {
    const url = request.nextUrl.clone();
    if (!pathname.startsWith("/admin") && !pathname.startsWith("/api")) {
      url.pathname = pathname === "/" ? "/admin" : `/admin${pathname}`;
      return NextResponse.rewrite(url);
    }

  }

  const requestHeaders = new Headers(request.headers);
  const isFr = pathname === "/fr" || pathname.startsWith("/fr/") || pathname.endsWith("/fr");
  requestHeaders.set("x-locale", isFr ? "fr" : "en");
  // Blog articles serve both languages under /blog/<slug>, so the pathname
  // locale cannot decide <html lang>: forward the article slug and let the
  // root layout resolve the language from the post frontmatter.
  const blogSlug = blogSlugFromPath(pathname);
  if (blogSlug) requestHeaders.set("x-blog-slug", blogSlug);


  if (pathname.startsWith("/api/") && request.method !== "OPTIONS") {
    const response = NextResponse.next({
      request: {
        headers: requestHeaders
      }
    });
    response.headers.set("x-api-start", String(Date.now()));
    return response;
  }


  const nonceBytes = crypto.getRandomValues(new Uint8Array(16));
  const nonce = btoa(String.fromCharCode(...nonceBytes));
  requestHeaders.set("x-nonce", nonce);

  const response = NextResponse.next({
    request: {
      headers: requestHeaders
    }
  });

  response.headers.set("Content-Security-Policy", buildCsp(nonce));
  response.headers.set("Content-Signal", "search=yes,ai-train=yes,ai-input=yes,use=reference");

  return response;
}

export const config = {
  matcher: [

  "/((?!_next/static|_next/image|favicon.ico|icons/|sitemap\\.xml|sitemap-main\\.xml|new-sitemap\\.xml|robots\\.txt).*)"]

};