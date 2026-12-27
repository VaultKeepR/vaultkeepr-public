import type { Metadata } from "next";
import Link from "next/link";
import { APP_NAME } from "@/lib/branding";
import { LegalPageShell } from "@/components/legal/LegalPageShell";

export const metadata: Metadata = {
  title: `Terms of Service | ${APP_NAME}`,
  description: "Terms of Service for VaultKeepR mobile app, extension, sync, and premium features.",
  alternates: { canonical: "/terms", languages: { "x-default": "/terms", en: "/terms", fr: "/fr/terms" } },
  openGraph: { images: [{ url: "/opengraph-image" }],
    type: "website",
    alternateLocale: ["fr_FR"],
    locale: "en_US",
    title: `Terms of Service | ${APP_NAME}`,
    description: "Terms of Service for VaultKeepR mobile app, extension, sync, and premium features.",
    url: "/terms"
  },
  twitter: {
    card: "summary_large_image",
    title: `Terms of Service | ${APP_NAME}`,
    description: "Terms of Service for VaultKeepR mobile app, extension, sync, and premium features."
  }
};

export default function TermsPage() {
  return (
    <LegalPageShell
      label="Legal"
      title="Terms of Service"
      updated="Last updated: October 2026"
      pageFooter={
        <p className="mt-12 pt-6 border-t border-vk-border text-sm text-vk-muted">
          <Link href="/privacy" className="text-vk-accent hover:underline mr-4">
            Privacy Policy
          </Link>
          <a href="https://docs.vaultkeepr.xyz/docs" className="text-vk-accent hover:underline mr-4">
            Documentation
          </a>
          <Link href="/security" className="text-vk-accent hover:underline mr-4">
            Security
          </Link>
        </p>
      }
    >
          <section>
            <h2 id="acceptance" className="text-lg font-semibold text-vk-text mt-8 mb-2 scroll-mt-24">1. Acceptance</h2>
            <p>
              By accessing or using {APP_NAME} (the &quot;Service&quot;), including the website, browser extension,
              mobile applications where available, APIs we operate, and related features, you agree to these Terms of
              Service. If you do not agree, do not use the Service.
            </p>
          </section>

          <section>
            <h2 id="description-of-the-service" className="text-lg font-semibold text-vk-text mt-8 mb-2 scroll-mt-24">2. Description of the Service</h2>
            <p>
              {APP_NAME} is a password and secrets manager built around client-side encryption. Depending on the
              product surface you use, the Service may include:
            </p>
            <ul className="list-disc pl-6 mt-2 space-y-1">
              <li>
                <strong>Vault:</strong> storage of credentials, notes, identities, and data, encrypted on your
                device before any optional upload.
              </li>
              <li>
                <strong>Multi-modal authentication:</strong> unlock your vault using your Account Identity + Password, NFC tags, or Passkeys.
              </li>
              <li>
                <strong>Cross-platform accessibility:</strong> synchronized access via iOS, Android, and Browser Extension.
              </li>
              <li>
                <strong>Secure Documents:</strong> encrypted and fragmented storage of personal documents on IPFS.
              </li>
              <li>
                <strong>Scan tools:</strong> integrated local tools such as DApp tracking, breach scanner, and security badge.
              </li>
              <li>
                <strong>Smart Account (Account Abstraction):</strong> an embedded smart contract account automatically derived from your master password or hardware key to manage access and operations securely without requiring third-party apps.
              </li>
              <li>
                <strong>Digital Legacy:</strong> an optional feature allowing you to configure an inactivity switch (Dead Man&apos;s Switch) to automatically transfer your end-to-end encrypted vault to beneficiaries designated by an email address or an account identifier. An encrypted envelope is prepared for each beneficiary; the contract keeps a reference and the delays, and the encrypted envelope is stored off the blockchain.
              </li>
              <li>
                <strong>Master password:</strong> chosen by you to encrypt or unlock the vault locally; we cannot
                recover it or read your vault contents.
              </li>
              <li>
                <strong>Optional sync:</strong> encrypted vault data may be uploaded to decentralized storage (e.g.
                IPFS). A lightweight registry may associate your public account address with the latest content
                identifier (CID) you publish, so clients can find your backup, without granting us access to plaintext
                data.
              </li>
              <li>
                <strong>Browser extension:</strong> may run on websites you visit to offer autofill, save prompts, or
                related helpers when you choose to use them.
              </li>
              <li>
                <strong>Email alias (optional):</strong> creation of forwarding addresses tied to your account, with
                routing configuration stored on our infrastructure as described in the Privacy Policy.
              </li>
              <li>
                <strong>Fragmented recovery (e.g. premium):</strong> optional workflows that split recovery material;
                manifests or pointers may be stored so you can recover using information you hold, not so we can read
                your secrets.
              </li>
              <li>
                <strong>Premium:</strong> paid plans (e.g. via Stripe) unlocking additional features as described at
                checkout.
              </li>
            </ul>
          </section>

          <section>
            <h2 id="eligibility" className="text-lg font-semibold text-vk-text mt-8 mb-2 scroll-mt-24">3. Eligibility</h2>
            <p>
              You must be of legal age to form a binding contract in your jurisdiction. If you use the Service on
              behalf of an organisation, you represent that you are authorised to do so.
            </p>
          </section>

          <section>
            <h2 id="your-responsibilities" className="text-lg font-semibold text-vk-text mt-8 mb-2 scroll-mt-24">4. Your responsibilities</h2>
            <p>You are responsible for:</p>
            <ul className="list-disc pl-6 mt-2 space-y-1">
              <li>
                Safeguarding your account identity, master password, NFC physical tags or chips, recovery phrases, fragmented recovery shares, and any other
                secrets. Loss or compromise may result in permanent loss of access or data. We cannot restore encrypted
                content without them. You are solely responsible for the physical security of your NFC hardware.
              </li>
              <li>
                Ensuring your use complies with applicable laws, site terms of third-party services you interact with,
                and these Terms.
              </li>
              <li>
                Not using the Service for unlawful, abusive, or fraudulent purposes, or to infringe others&apos; rights.
              </li>
              <li>
                Reviewing transactions and signatures requested by the Service or your embedded Smart Account before approving
                them.
              </li>
              <li>
                The correct designation and update of your beneficiaries&apos; email addresses or account identifiers under the Digital Legacy feature, as well as the regular sending of heartbeats to prevent premature execution of the inheritance process.
              </li>
            </ul>
          </section>

          <section>
            <h2 id="subscriptions-and-payments" className="text-lg font-semibold text-vk-text mt-8 mb-2 scroll-mt-24">5. Subscriptions and payments</h2>
            <p>
              Certain features require a paid subscription processed through Stripe, Apple In-App Purchase, or Google Play,
              depending on the platform. Prices, billing cycles, and applicable taxes are displayed at checkout.
            </p>
            <h3 className="text-base font-medium text-vk-text mt-4 mb-1">5.1 Plans and pricing</h3>
            <p>{APP_NAME} offers the following plans:</p>
            <ul className="list-disc pl-6 mt-2 space-y-1">
              <li><strong>Free:</strong> core vault features at no cost (unlimited logins, 10 MB cloud, 1 secure document, 5 MB/file).</li>
              <li><strong>Premium:</strong> €2.49/month or €17.99/year: unlocks TOTP, email aliases, Shamir recovery, 1 GB cloud, 2 secure documents, 25 MB/file.</li>
              <li><strong>Cloud Pro:</strong> €3.99/month or €39.99/year: 50 GB cloud, 5 secure documents, 25 MB/file.</li>
              <li><strong>Ultimate (bundle):</strong> €6.99/month or €69.99/year: includes all Premium features, unlimited cloud storage and documents (fair use policy), 50 MB/file.</li>
              <li><strong>Lifetime (Crypto):</strong> €299 one-time payment: equivalent to Ultimate, paid anonymously in cryptocurrency. Valid for the lifetime of the service.</li>
            </ul>
            <p className="mt-2">
              Prices may be adjusted; any change applies to the next billing cycle after notice.
            </p>
            <h3 className="text-base font-medium text-vk-text mt-4 mb-1">5.2 Fair-use policy (Cloud storage)</h3>
            <p>
              Unlimited cloud storage on the Ultimate and Lifetime plans is subject to a fair use policy in case of excessive usage.
              {APP_NAME} reserves the right to contact users whose storage, bandwidth, or API consumption significantly exceeds normal personal use.
              Using the Service as a CDN, for automated scraping, or sharing a single account across multiple users is strictly prohibited and may result in corrective measures such as upload restrictions or account suspension. In case of inappropriate use, the cloud storage quota of the Ultimate and Lifetime plans may be reduced to 500 GB.
            </p>
            <h3 className="text-base font-medium text-vk-text mt-4 mb-1">5.3 Automatic renewal</h3>
            <p>
              Subscriptions renew automatically at the end of each billing period unless you cancel before the
              renewal date. You can cancel at any time from your account on the Service (web/extension), or via your
              Apple ID subscription settings (iOS) or Google Play subscriptions (Android). Cancellation takes effect
              at the end of the current paid period; no partial refund is issued for unused time within a billing cycle.
            </p>
            <h3 className="text-base font-medium text-vk-text mt-4 mb-1">5.4 Right of withdrawal (EU consumers)</h3>
            <p>
              Under EU consumer law, you normally have a 14-day right of withdrawal for online purchases. However,
              by subscribing and immediately accessing Premium digital content, you expressly consent to the
              performance of the contract beginning before the withdrawal period ends and acknowledge that you
              thereby lose your right of withdrawal, in accordance with Article L221-28, 13° of the French Consumer
              Code and Directive 2011/83/EU, Article 16(m).
            </p>
            <h3 className="text-base font-medium text-vk-text mt-4 mb-1">5.5 Refunds</h3>
            <p>
              Given the nature of the digital service (instant access upon subscription), refunds are generally not
              provided. Exceptions may apply where required by mandatory law or in cases of demonstrable service
              failure.
            </p>
            <p className="mt-2 text-vk-accent font-medium">
              <strong>Cryptocurrency Payments (Lifetime Plan):</strong> Due to the anonymous, irreversible, and volatile nature of blockchain transactions, cryptocurrency payments are strictly non-refundable under any circumstances. Furthermore, since no email address is required or collected during a crypto checkout, <strong>you are solely responsible for securely storing your generated Lifetime License Key</strong>. If you lose your key, we have no technical way to recover it or verify your identity.
            </p>
            <h3 className="text-base font-medium text-vk-text mt-4 mb-1">5.6 License keys</h3>
            <p>
              Premium access is delivered via license keys (format: VK-XXXX-XXXX-XXXX). A license key is
              personal, tied to the address used at purchase, and may not be resold or transferred.
              Each key may be activated on up to 3 devices (Premium), 5 (Cloud Pro) or 10 (Ultimate) simultaneously. Beyond this limit, the device used least recently is removed from the key&apos;s list.
            </p>
          </section>

          <section>
            <h2 id="third-party-services" className="text-lg font-semibold text-vk-text mt-8 mb-2 scroll-mt-24">6. Third-party services</h2>
            <p>
              The Service relies on third parties (blockchain networks, IPFS nodes and gateways, account abstraction infrastructure providers (e.g., bundlers, paymasters),
              payment processors, hosting, email delivery for aliases, analytics or error reporting where used). Their
              terms and privacy policies apply to your use of those services. We are not responsible for outages,
              policy changes, or conduct of third parties.
            </p>
          </section>

          <section>
            <h2 id="intellectual-property" className="text-lg font-semibold text-vk-text mt-8 mb-2 scroll-mt-24">7. Intellectual property</h2>
            <p>
              The Service, branding, and software are protected by intellectual property laws. We grant you a limited,
              revocable, non-exclusive licence to use the Service for personal or internal business use in line with
              these Terms. You may not reverse engineer, scrape, or misuse the Service in ways that harm us or other
              users.
            </p>
          </section>

          <section>
            <h2 id="changes-suspension-termination" className="text-lg font-semibold text-vk-text mt-8 mb-2 scroll-mt-24">8. Changes, suspension, termination</h2>
            <p>
              We may modify, suspend, or discontinue parts of the Service (including free features) with reasonable
              notice where practicable. We may suspend or terminate access for breach of these Terms or risk to the
              Service. Provisions that by nature should survive (e.g. disclaimers, limitations) survive termination.
            </p>
          </section>

          <section>
            <h2 id="no-warranty" className="text-lg font-semibold text-vk-text mt-8 mb-2 scroll-mt-24">9. No warranty</h2>
            <p>
              The Service is provided &quot;as is&quot; and &quot;as available&quot;. To the fullest extent permitted by
              law, we disclaim warranties of merchantability, fitness for a particular purpose, and non-infringement. We
              do not warrant uninterrupted, error-free, or completely secure operation. Decentralised networks and
              third-party infrastructure may fail or behave unpredictably.
            </p>
          </section>

          <section>
            <h2 id="limitation-of-liability" className="text-lg font-semibold text-vk-text mt-8 mb-2 scroll-mt-24">10. Limitation of liability</h2>
            <p>
              To the maximum extent permitted by law, {APP_NAME} and its operators, affiliates, and suppliers shall not
              be liable for any indirect, incidental, special, consequential, or punitive damages, or for loss of data,
              profits, goodwill, or business, arising from your use of or inability to use the Service, even if advised
              of the possibility. Our aggregate liability for claims relating to the Service shall not exceed the
              greater of (a) amounts you paid us for the Service in the twelve months before the claim or (b) one
              hundred euros (€100), except where mandatory law provides otherwise (e.g. consumer rights that cannot be
              waived).
            </p>
          </section>

          <section>
            <h2 id="governing-law-and-disputes" className="text-lg font-semibold text-vk-text mt-8 mb-2 scroll-mt-24">11. Governing law and disputes</h2>
            <p>
              These Terms are governed by applicable law without regard to conflict-of-law rules that would require
              another jurisdiction&apos;s law. If you are a consumer, you may benefit from mandatory protections of the
              country where you live; nothing in these Terms limits those rights.
            </p>
          </section>

          <section>
            <h2 id="changes-to-these-terms" className="text-lg font-semibold text-vk-text mt-8 mb-2 scroll-mt-24">12. Changes to these Terms</h2>
            <p>
              We may update these Terms. The &quot;Last updated&quot; date will change. Where changes are material, we
              will use reasonable means to notify you (e.g. in-app or on the website). Continued use after the effective
              date constitutes acceptance unless mandatory law requires a different process.
            </p>
          </section>

          <section>
            <h2 id="operator" className="text-lg font-semibold text-vk-text mt-8 mb-2 scroll-mt-24">13. Operator</h2>
            <p>
              {APP_NAME} is operated by Lacroix Justin, sole proprietor (entrepreneur individuel), registered with the Rouen Trade and Companies Register under SIREN 792 021 917, 106 rue Frédéric Mistral, 76410 Cléon, France. Hosting: the same person, at the same address, on a dedicated server located in France.
            </p>
          </section>

          <section>
            <h2 id="contact" className="text-lg font-semibold text-vk-text mt-8 mb-2 scroll-mt-24">14. Contact</h2>
            <p>
              For questions about these Terms, contact us at{" "}
              <a href="mailto:contact@vaultkeepr.xyz" className="text-vk-accent hover:underline">contact@vaultkeepr.xyz</a>{" "}
              or through the channels indicated on the main website.
            </p>
          </section>
        </LegalPageShell>);

}
