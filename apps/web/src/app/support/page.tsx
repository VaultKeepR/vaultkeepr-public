import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { APP_NAME } from "@/lib/branding";
import {
  HelpCircle,
  Shield,
  Smartphone,
  Chrome,
  Globe,
  Key,
  RefreshCw,
  CreditCard } from
"lucide-react";

import { LegalPageShell } from "@/components/legal/LegalPageShell";
import { Faq } from "@/components/landing/Faq";
import { buildFaqPageJsonLd } from "@/lib/seoFaq";
import { getSiteOrigin } from "@/lib/siteUrl";

export const metadata: Metadata = {
  title: `Support & Help Center | ${APP_NAME}`,
  description:
    "Get help with VaultKeepR: apps, browser extension, IPFS vault sync, premium subscriptions, and fragmented recovery.",
  alternates: {
    canonical: "/support",
    languages: {
      "x-default": "/support",
      en: "/support",
      fr: "/fr/support"
    }
  },
  openGraph: { images: [{ url: "/opengraph-image" }],
    type: "website",
    alternateLocale: ["fr_FR"],
    locale: "en_US",
    title: `Support & Help Center | ${APP_NAME}`,
    description:
      "Get help with VaultKeepR: apps, browser extension, IPFS vault sync, premium subscriptions, and fragmented recovery.",
    url: "/support"
  },
  twitter: {
    card: "summary_large_image",
    title: `Support & Help Center | ${APP_NAME}`,
    description:
      "Get help with VaultKeepR: apps, browser extension, IPFS vault sync, premium subscriptions, and fragmented recovery."
  }
};

const faqs = [
{
  icon: Key,
  question: "I lost access to my account. Can I recover my vault?",
  answer:
  "Yes — if you set up Fragmented Recovery before losing access. VaultKeepR uses Shamir Secret Sharing to split your master key into 5 fragments stored across your device, IPFS, a trusted contact, a smart contract, and our API. You need 3 of the 5 to reconstruct. If you never set up recovery fragments, the vault cannot be recovered — your master key is never held by us."
},
{
  icon: RefreshCw,
  question: "My vault is not syncing across devices.",
  answer:
  "Vault sync uses IPFS. After saving changes on one device, your IPFS CID is updated on our server. To sync on another device, open the app and pull down to refresh, or navigate away and back to the vault. Make sure you are authenticated with the same account address on both devices. If the issue persists, check your connection and try again."
},
{
  icon: CreditCard,
  question: "How do I restore my premium on a new device?",
  answer:
  "On iOS: go to Settings > Premium > Restore Purchase. This re-validates your App Store receipt and retrieves your license key. On the web or extension: enter your license key manually in Settings > Premium > Activate License. Your license key was emailed to you at purchase. If you cannot find it, contact support with your order ID."
},
{
  icon: Smartphone,
  question: "AutoFill is not working on iOS.",
  answer:
  "Go to iPhone Settings > General > AutoFill & Passwords > AutoFill Passwords, and make sure VaultKeepR is enabled. You may need to disable other password managers (like iCloud Keychain) to avoid conflicts. Then open a login form in Safari or any app — iOS will offer AutoFill from VaultKeepR after authenticating with Face ID."
},
{
  icon: Chrome,
  question: "The Chrome extension is not filling passwords on a site.",
  answer:
  "Some sites use custom input elements that block standard autofill. Click the VaultKeepR icon in the extension toolbar, select the credential, and use the manual fill option. If the site is using an iframe or shadow DOM, the extension may not detect the fields automatically. You can copy the password with one click as a workaround."
},
{
  icon: Shield,
  question: "I found a security vulnerability.",
  answer:
  "Please report it through our coordinated disclosure process at security@vaultkeepr.xyz, and do not disclose publicly before we have had a chance to patch. There is no standing bounty for emailed reports: security rewards are distributed through the public Vault Challenge, and the next edition is in preparation. The Security page has the full scope and rules."
}];


export default async function SupportPage() {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  // Same array as the rendered <details>: the JSON-LD cannot drift from the DOM.
  const faqJsonLd = buildFaqPageJsonLd(
    faqs.map(({ question, answer }) => ({ question, answer })),
    { url: `${getSiteOrigin()}/support`, inLanguage: "en-US" }
  );

  return (
    <>
      <script
        type="application/ld+json"
        nonce={nonce}
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />
      <LegalPageShell
      label="Support"
      title="Support"
      withToc={false}
      pageFooter={
        <p className="mt-12 pt-6 border-t border-vk-border text-sm text-vk-muted">
          <Link href="/privacy" className="text-vk-accent hover:underline mr-4">
            Privacy Policy
          </Link>
          <Link href="/terms" className="text-vk-accent hover:underline mr-4">
            Terms of Service
          </Link>
          <Link href="/security" className="text-vk-accent hover:underline mr-4">
            Security & Vault Challenge
          </Link>
        </p>
      }
    >
        <p className="lead" style={{ marginTop: 0 }}>
          Find answers to common questions or reach us directly.
        </p>

        <div className="vk-cards" data-stagger style={{ marginTop: 28 }}>
          <a className="vk-card vk-reveal" href="mailto:support@vaultkeepr.xyz">
            <span className="k">Email Support</span>
            <h3>support@vaultkeepr.xyz</h3>
            <p>We aim to respond within 48 hours.</p>
          </a>

          <a
            className="vk-card vk-reveal"
            href="https://github.com/VaultKeepR/vaultkeepr-public/issues"
            target="_blank"
            rel="noopener noreferrer"
          >
            <span className="k">GitHub Issues</span>
            <h3>vaultkeepr-public</h3>
            <p>Bug reports and feature requests.</p>
          </a>
        </div>

        {}
        <div className="mt-14">
          <div className="flex items-center gap-2 mb-6">
            <HelpCircle className="h-5 w-5 text-vk-accent" />
            <h2 className="text-lg font-semibold text-vk-text">
              Frequently Asked Questions
            </h2>
          </div>

          <Faq items={faqs.map(({ question, answer }) => ({ question, answer }))}
            linkLabel="Direct link to this question" />
        </div>

        {}
        <div className="mt-14">
          <h2 className="text-lg font-semibold text-vk-text mb-4">
            Platform Documentation
          </h2>
          <div className="grid gap-3 sm:grid-cols-3">
            {[
            { icon: Smartphone, label: "iOS App", href: "https://docs.vaultkeepr.xyz/docs" },
            { icon: Chrome, label: "Chrome Extension", href: "https://docs.vaultkeepr.xyz/docs" },
            { icon: Globe, label: "Web App", href: "https://docs.vaultkeepr.xyz/docs" }].
            map(({ icon: Icon, label, href }) =>
            <Link
              key={label}
              href={href}
              className="flex items-center gap-3 p-4 rounded-xl border border-vk-border bg-vk-bg-subtle hover:border-vk-accent/50 hover:bg-vk-bg-subtle/80 transition-colors group">

                <Icon className="h-4 w-4 text-vk-muted group-hover:text-vk-accent transition-colors" />
                <span className="text-sm font-medium text-vk-text group-hover:text-vk-accent transition-colors">
                  {label}
                </span>
              </Link>
            )}
          </div>
        <p className="mt-6 text-sm text-vk-muted">
          Locked out of an account on another service?{" "}
          <Link href="/forgot-password" className="text-vk-accent hover:underline">Read our account recovery guides</Link>.
        </p>
        </div>
    </LegalPageShell>
    </>
  );
}
