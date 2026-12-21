const path = require("path");
// Retired blog URLs (301) live in one JSON table read by both this config and
// apps/web/src/lib/blogRedirects.ts, so the app redirect and the listing
// filters can never drift apart.
const retiredBlogRedirects = require("./src/data/blogRedirects.json");

const nextConfig = {
  poweredByHeader: false,
  staticPageGenerationTimeout: 300,
  // Next 15.2+ streams <title>/meta/canonical/OG into the body for every
  // User-Agent not in htmlLimitedBots — invisible to non-JS crawlers
  // (GPTBot, ClaudeBot, PerplexityBot, …) and to any truncated parse.
  // Our generateMetadata are synchronous, so blocking on metadata costs
  // ~nothing: serve complete head-first HTML to ALL agents. This also
  // covers AI crawlers that rotate user-agent strings.
  htmlLimitedBots: /.*/,
  transpilePackages: ["@vaultkeepr/site-icons"],
  experimental: {
    ...(process.env.NEXT_BUILD_CPUS ? { cpus: Number(process.env.NEXT_BUILD_CPUS) } : {})
  },
  images: {
    formats: ["image/avif", "image/webp"],
    // The largest source in public/ is 804 px wide. The defaults offered
    // variants up to 3840 px for a 540 px source, which bloated the preload
    // header and made the optimizer generate variants nobody requests.
    deviceSizes: [320, 420, 540, 640, 828, 1080],
    imageSizes: [96, 128, 160, 240]
  },
  async headers() {
    return [
    {
      source: "/:path*",
      headers: [


      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "DENY" },
      {
        key: "Strict-Transport-Security",
        value: "max-age=31536000; includeSubDomains; preload"
      },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      {
        key: "Permissions-Policy",
        value: "camera=(), microphone=(), geolocation=()"
      }]

    },
    {
      source: "/vault/:path*",
      headers: [
      {
        key: "Content-Security-Policy",
        value:
        "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'self' https://api.pwnedpasswords.com; img-src 'self' data: blob:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"
      },
      {
        key: "Permissions-Policy",
        value: "camera=(), microphone=(), geolocation=(), publickey-credentials-get=(self)"
      }]
    },
    {
      source: "/robots.txt",
      headers: [
      {
        key: "Cache-Control",
        value: "public, max-age=3600, s-maxage=3600"
      }]

    },
    {
      source: "/premium/checkout/:path*",
      headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }]
    },
    {
      source: "/fr/premium/checkout/:path*",
      headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }]
    },
    {
      source: "/fact-sheet",
      headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }]
    },
    {
      source: "/fact-sheet/:path*",
      headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }]
    },

    {
      source: "/blog/:slug/opengraph-image",
      headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }]
    },
    {
      source: "/blog/:slug/twitter-image",
      headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }]
    },
    {
      source: "/opengraph-image",
      headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }]
    },
    {
      source: "/twitter-image",
      headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }]
    },
    {
      source: "/_next/image/:path*",
      headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }]
    },
    {
      source: "/_next/static/:path*",
      headers: [
      { key: "X-Robots-Tag", value: "noindex, nofollow" },
      {
        key: "Cache-Control",
        value: "public, max-age=31536000, immutable"
      }]

    },
    {
      source: "/screenshots/:path*",
      headers: [
      {
        key: "Cache-Control",
        value: "public, max-age=31536000, immutable"
      }]

    }];

  },
  async rewrites() {
    return [
      {
        source: "/fact-sheet",
        destination: "/fact-sheet/index.html"
      },
      {
        source: "/fact-sheet/en",
        destination: "/fact-sheet/en.html"
      },
      {
        source: "/fact-sheet/fr",
        destination: "/fact-sheet/index.html"
      }
    ];
  },
  async redirects() {
    return [
    {
      source: "/sitemap.xml",
      destination: "/new-sitemap.xml",
      permanent: true
    },
    {
      source: "/sitemap_index.xml",
      destination: "/new-sitemap.xml",
      permanent: true
    },
    {
      source: "/docs/fr",
      destination: "https://docs.vaultkeepr.xyz/fr",
      permanent: true
    },
    {
      source: "/fr/docs",
      destination: "https://docs.vaultkeepr.xyz/fr/docs",
      permanent: true
    },
    {
      source: "/docs",
      destination: "https://docs.vaultkeepr.xyz",
      permanent: true
    },
    {
      // /migrate is a real hub page (apps/web/migrate/page.tsx) since
      // 2026-12-10: it lists the five site guides and links the docs hub for
      // the other sources, so every guide has a crawlable internal link. The
      // docs-only redirect that used to sit here was removed on purpose.
      source: "/migrate/:slug((?!1password$|bitwarden$|vaultwarden$|lastpass$|keeper$|apple-keychain$).*)",
      destination: "https://docs.vaultkeepr.xyz/migrate/:slug",
      permanent: true
    },
    {
      // French twin of the hub (/fr/migrate/page.tsx).
      source: "/fr/migrate/:slug((?!1password$|bitwarden$|vaultwarden$|lastpass$|keeper$|apple-keychain$).*)",
      destination: "https://docs.vaultkeepr.xyz/fr/migrate/:slug",
      permanent: true
    },
    {
      source: "/security/fr",
      destination: "/fr/security",
      permanent: true
    },
    {
      source: "/faq",
      destination: "https://docs.vaultkeepr.xyz/faq",
      permanent: true
    },
    {
      source: "/fr/faq",
      destination: "https://docs.vaultkeepr.xyz/fr/faq",
      permanent: true
    },
    {
      source: "/changelog",
      destination: "https://docs.vaultkeepr.xyz/changelog",
      permanent: true
    },
    {
      source: "/fr/changelog",
      destination: "https://docs.vaultkeepr.xyz/fr/changelog",
      permanent: true
    },
    {
      source: "/security/fr",
      destination: "/fr/security",
      permanent: true
    },
    {
      source: "/shop",
      destination: "/",
      permanent: false
    },
    {
      source: "/shop/fr",
      destination: "/fr",
      permanent: false
    },
    {
      source: "/fr/shop",
      destination: "/fr",
      permanent: false
    },
    {
      source: "/terms/fr",
      destination: "/fr/terms",
      permanent: true
    },
    {
      source: "/privacy/fr",
      destination: "/fr/privacy",
      permanent: true
    },
    {
      source: "/landing",
      destination: "/",
      permanent: true
    },
    // 404 fixes — audit SEO 2026-11-23 (§4.5)
    {
      source: "/fr/self-hosted",
      destination: "/fr/auto-heberge",
      permanent: true
    },
    {
      source: "/auto-heberge",
      destination: "/fr/auto-heberge",
      permanent: true
    },
    {
      source: "/fr/zero-knowledge",
      destination: "/zero-knowledge",
      permanent: true
    },
    {
      source: "/teams",
      destination: "/pricing",
      permanent: true
    },
    {
      source: "/features/authentication",
      destination: "/security",
      permanent: true
    },
    {
      source: "/cdn-cgi/l/email-protection",
      destination: "/",
      permanent: true
    },
    {
      source: "/cdn-cgi/:path*",
      destination: "/",
      permanent: true
    },
    // 2026-12-14: wallet-authentication articles retired from the blog. Exact
    // sources so no other URL is captured; permanent (308).
    {
      source: "/blog/wallet-authentication-explained",
      destination: "/blog/passwordless-password-manager-guide",
      permanent: true
    },
    {
      source: "/fr/blog/wallet-authentication-explained",
      destination: "/blog/passwordless-password-manager-guide",
      permanent: true
    },
    {
      source: "/blog/authentification-wallet-expliquee",
      destination: "/blog/guide-gestionnaire-passwordless",
      permanent: true
    },
    {
      source: "/fr/blog/authentification-wallet-expliquee",
      destination: "/blog/guide-gestionnaire-passwordless",
      permanent: true
    },
    // Blog dedup (2026-11-14): the retired slugs answer 301 in the app too, so
    // a missing CDN rule cannot resurrect a duplicate page. Table:
    // src/data/blogRedirects.json.
    ...Object.entries(retiredBlogRedirects).map(([source, destination]) => ({
      source,
      destination,
      // 301, not Next's `permanent: true` (308): the SEO contract for these
      // content URLs is an explicit 301, matching the edge rules.
      statusCode: 301
    }))];

  },
  experimental: {
    optimizePackageImports: ["lucide-react", "@heroicons/react"],
  },
  transpilePackages: [
  "@vaultkeepr/core",
  "@vaultkeepr/cloud",
  "@vaultkeepr/ipfs",
  "@vaultkeepr/i18n",
  "@vaultkeepr/ui",
  "@vaultkeepr/sync",
  "@vaultkeepr/legacy",
  "@vaultkeepr/smart-account"],


  webpack: (config, { isServer, webpack }) => {
    config.resolve.alias = {
      ...config.resolve.alias,

      "@vaultkeepr/i18n": path.resolve(
        __dirname,
        "../../packages/i18n/src/index.ts"
      ),
      "@vaultkeepr/i18n/fr$": path.resolve(
        __dirname,
        "../../packages/i18n/src/fr.ts"
      ),
      "openpgp/lightweight": path.resolve(
        __dirname,
        "node_modules/openpgp/dist/lightweight/openpgp.min.mjs"
      )
    };
    config.resolve.fallback = {
      ...config.resolve.fallback,
      "@react-native-async-storage/async-storage": false,
      "pino-pretty": false
    };

    if (!isServer) {
      config.resolve.fallback = {
        ...config.resolve.fallback,
        crypto: require.resolve("crypto-browserify"),
        stream: require.resolve("stream-browserify"),
        buffer: require.resolve("buffer"),
        process: require.resolve("process/browser")
      };
      config.plugins.push(
        new webpack.ProvidePlugin({
          process: "process/browser",
          Buffer: ["buffer", "Buffer"]
        })
      );
      config.plugins.push(
        new webpack.NormalModuleReplacementPlugin(/^node:/, (resource) => {
          const fallbackMap = {
            crypto: "crypto-browserify",
            stream: "stream-browserify",
            buffer: "buffer",
            process: "process/browser"
          };
          const mod = resource.request.replace(/^node:/, "");
          resource.request = fallbackMap[mod] || mod;
        })
      );
    }



    config.resolve.alias["@automerge/automerge"] = path.resolve(
      __dirname,
      "node_modules/@automerge/automerge/dist/mjs/entrypoints/fullfat_base64.js"
    );

    return config;
  }
};

module.exports = nextConfig;