import type { Metadata } from "next";
import { DM_Sans } from "next/font/google";
import { headers } from "next/headers";
import "./globals.css";
import { Providers } from "@/components/Providers";
import { SkipToContent } from "@/components/SkipToContent";
import { APP_NAME } from "@/lib/branding";
import { getMetadataBase, getSiteOrigin } from "@/lib/siteUrl";
import { getPostBySlug } from "@/lib/blogUtils";
import { getPublicSecurityEmail } from "@/lib/securityContact";
import { VAULT_KEEPER_MASTODON_URL } from "@/lib/socialUrls";
import { ORGANIZATION_SAME_AS_URLS } from "@/lib/organizationSameAs";
import type { Locale } from "@/context/LocaleContext";
import { pickPublicMessages } from "@/lib/publicI18n";
import { en as enMessages } from "@vaultkeepr/i18n";
import { fr as frMessages } from "@vaultkeepr/i18n/fr";

const UMAMI_WEBSITE_ID = process.env.NEXT_PUBLIC_UMAMI_WEBSITE_ID || "";
const UMAMI_SRC = process.env.NEXT_PUBLIC_UMAMI_SRC || "https://analytics.vaultkeepr.xyz/script.js";
// Preconnect to the analytics host: without it the script pays a fresh DNS
// lookup and TLS handshake inside the mobile critical-path window.
const UMAMI_ORIGIN = (() => {
  try {
    return new URL(UMAMI_SRC).origin;
  } catch {
    return "https://analytics.vaultkeepr.xyz";
  }
})();

const dmSans = DM_Sans({
  subsets: ["latin"],
  variable: "--font-dm-sans"
});

const defaultDescription =
  "VaultKeepR encrypts passwords on your device before storage. No email, no account, no tracking. Clients, SDK and smart contracts open source (MIT). Try free on Chrome, iOS & Android.";
const defaultTitle = `Zero-Knowledge Password Manager | ${APP_NAME} | No Account`;

export const metadata: Metadata = {
  metadataBase: getMetadataBase(),
  title: defaultTitle,
  description: defaultDescription,
  applicationName: APP_NAME,
  alternates: {
    types: {
      "application/rss+xml": `${getSiteOrigin()}/feed.xml`
    }
  },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true }
  },
  verification: {
    google: "aRRL3aia4t8vG3gamRb8n3UHgoPrOydNU9tpoPuG5T0"
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    alternateLocale: ["fr_FR"],
    siteName: APP_NAME,
    title: defaultTitle,
    description: defaultDescription,
    images: [{ url: "/opengraph-image" }]
  },
  twitter: {
    card: "summary_large_image",
    site: "@vaultkeepr_xyz",
    creator: "@vaultkeepr_xyz",
    title: defaultTitle,
    description: defaultDescription
  }
};

// Root layout must stay SYNCHRONOUS: awaiting request APIs (headers()) here
// turns the document into a streamed shell and pushes <title>, meta
// description, canonical and OG tags OUT of <head> into a late body chunk —
// invisible to non-JS crawlers (GPTBot, ClaudeBot, PerplexityBot) and delayed
// for Googlebot. Everything request-scoped (nonce, locale, JSON-LD) lives in
// RequestScopedShell below, which streams after the static head.
export default async function RootLayout({
  children
}: Readonly<{children: React.ReactNode;}>) {
  // The middleware resolves the document language from the pathname and
  // exposes it as x-locale. Emitting it here (instead of a hardcoded "en")
  // keeps <html lang> consistent with hreflang and the sitemap on /fr pages.
  // Blog articles share /blog/<slug> for both languages: when the middleware
  // forwards the slug (x-blog-slug), the language comes from the article's
  // frontmatter instead, the same source as og:locale and the hreflang
  // cluster. metadata above stays a static export, so <head> is still emitted
  // first; htmlLimitedBots=/.*/ additionally blocks streaming for every agent.
  const headersList = await headers();
  const localeLang = headersList.get("x-locale") === "fr" ? "fr" : "en";
  const blogSlug = headersList.get("x-blog-slug");
  const documentLang = blogSlug ?
    getPostBySlug(blogSlug)?.lang ?? localeLang :
    localeLang;
  return (
    <html
      lang={documentLang}
      className={`dark ${dmSans.variable}`}
      suppressHydrationWarning>

      <body className="font-sans" suppressHydrationWarning>
        <link rel="me" href={VAULT_KEEPER_MASTODON_URL} />
        <RequestScopedShell>{children}</RequestScopedShell>
      </body>
    </html>);
}

async function RequestScopedShell({
  children
}: Readonly<{children: React.ReactNode;}>) {
  const headersList = await headers();
  const nonce = headersList.get("x-nonce") ?? undefined;
  const lang = (headersList.get("x-locale") || "en") as Locale;
  const siteOrigin = getSiteOrigin();

  const isFrench = lang === "fr";
  const securityEmail = getPublicSecurityEmail();
  const orgDescription = isFrench
    ? "Gestionnaire de mots de passe zero-knowledge décentralisé sans email, sans compte et sans trace."
    : defaultDescription;

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${siteOrigin}/#organization`,
        name: APP_NAME,
        url: siteOrigin,
        logo: {
          "@type": "ImageObject",
          url: `${siteOrigin}/icon.svg`,
          contentUrl: `${siteOrigin}/icon.svg`,
          width: 512,
          height: 512
        },
        description: orgDescription,
        sameAs: [...ORGANIZATION_SAME_AS_URLS],
        founder: {
          "@type": "Person",
          name: "Justin Lacroix",
          jobTitle: "Founder & CEO",
          url: `${siteOrigin}/about`,
          sameAs: [
            "https://x.com/0xJust1",
            "https://www.linkedin.com/in/justin-lacroix-vaultkeepr/"
          ]
        },
        // Omit the key entirely when no public address is configured: an empty
        // contactPoint array is a broken entity signal, not a neutral default.
        ...(securityEmail ?
          { contactPoint: [{
            "@type": "ContactPoint",
            contactType: "security",
            email: securityEmail,
            availableLanguage: ["English", "French"]
          }] } :
          {}),
        // "Worldwide" is a Text area, not a Country: schema.org has no
        // Country named Worldwide and the previous value failed validation.
        areaServed: ["Worldwide", { "@type": "Country", name: "France" }],
        knowsLanguage: ["en", "fr"],
        knowsAbout: [
          "Zero-Knowledge Cryptography",
          "Password Management",
          "IPFS Decentralized Storage",
          "WebAuthn Passkeys",
          "Account Abstraction",
          "Shamir Secret Sharing",
          "Password Security"
        ]
      },
      {
        "@type": "WebSite",
        "@id": `${siteOrigin}/#website`,
        name: APP_NAME,
        url: siteOrigin,
        description: orgDescription,
        inLanguage: isFrench ? "fr-FR" : "en-US",
        publisher: { "@id": `${siteOrigin}/#organization` },
        potentialAction: {
          "@type": "SearchAction",
          target: `${siteOrigin}/blog?q={search_term_string}`,
          "query-input": "required name=search_term_string"
        }
      }
    ]
  };

  // Flight carries only immutable public messages into the separate client
  // SSR module graph. A registerMessages() call in RSC cannot bootstrap it.
  // English fallback is merged here, on the server. The client module used to
  // import the whole `en` dictionary to fall back on a missing key, which
  // bundled 103 KB of translations into a shared chunk on every page.
  // French pages carry both locales so the header language switch works
  // without importing the dictionary in the client bundle. English pages carry
  // only their own namespaces, as before.
  const publicMessages = isFrench
    ? Object.freeze({
        en: pickPublicMessages(enMessages),
        fr: pickPublicMessages(frMessages, enMessages)
      })
    : Object.freeze({ en: pickPublicMessages(enMessages) });

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      {/* <html lang> is now emitted server-side from x-locale, so the previous
          client-side document.documentElement.lang patch is gone: it only
          corrected the DOM after hydration, never the HTML crawlers receive. */}
      {UMAMI_WEBSITE_ID && (
        <link rel="preconnect" href={UMAMI_ORIGIN} crossOrigin="" />
      )}
      {UMAMI_WEBSITE_ID && (
        <script
          nonce={nonce}
          src={UMAMI_SRC}
          data-website-id={UMAMI_WEBSITE_ID}
          data-domains="vaultkeepr.xyz"
          suppressHydrationWarning
          defer
        />
      )}
      <SkipToContent />
      {/* Adds the `.js` gate before the app markup is parsed, so `.vk-reveal`
          elements never flash in and back out while React hydrates. No DOM
          queries here: RevealRuntime owns the observer (and re-runs on
          client-side navigation). */}
      <script
        nonce={nonce}
        dangerouslySetInnerHTML={{ __html: "document.documentElement.classList.add('js');" }}
      />
      <Providers initialLocale={lang} initialMessages={publicMessages}>{children}</Providers>
    </>
  );
}