import type { Metadata } from "next";
import Link from "next/link";
import { APP_NAME } from "@/lib/branding";
import { LegalPageShell } from "@/components/legal/LegalPageShell";

export const metadata: Metadata = {
  title: `Privacy Policy | ${APP_NAME}`,
  description:
    "Learn how VaultKeepR protects your data: client-side zero-knowledge encryption, IPFS storage, and no ad trackers.",
  alternates: { canonical: "/privacy", languages: { "x-default": "/privacy", en: "/privacy", fr: "/fr/privacy" } },
  openGraph: { images: [{ url: "/opengraph-image" }],
    type: "website",
    alternateLocale: ["fr_FR"],
    locale: "en_US",
    title: `Privacy Policy | ${APP_NAME}`,
    description:
      "Learn how VaultKeepR protects your data: client-side zero-knowledge encryption, IPFS storage, and no ad trackers.",
    url: "/privacy"
  },
  twitter: {
    card: "summary_large_image",
    title: `Privacy Policy | ${APP_NAME}`,
    description:
      "Learn how VaultKeepR protects your data: client-side zero-knowledge encryption, IPFS storage, and no ad trackers."
  }
};

export default function PrivacyPage() {
  return (
    <LegalPageShell
      label="Legal"
      title="Privacy Policy"
      updated="Last updated: December 2026"
      pageFooter={
        <p className="mt-12 pt-6 border-t border-vk-border text-sm text-vk-muted">
          <Link href="/terms" className="text-vk-accent hover:underline mr-4">
            Terms of Service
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
            <h2 id="overview" className="text-lg font-semibold text-vk-text mt-8 mb-2 scroll-mt-24">1. Overview</h2>
            <p>
              {APP_NAME} is a zero-knowledge password manager. All encryption and decryption happens on your device.
              We have designed the Service to collect as little data as possible. This policy describes what data is
              processed when you use specific features.
            </p>
          </section>

          <section>
            <h2 id="data-we-never-have-access-to" className="text-lg font-semibold text-vk-text mt-8 mb-2 scroll-mt-24">2. Data we never have access to</h2>
            <p>By design, the following data never leaves your device and we cannot access or recover it:</p>
            <ul className="list-disc pl-6 mt-2 space-y-1">
              <li>Your master password.</li>
              <li>Your account private keys or NFC hardware seed. No outside signer is connected: the address your vault uses is derived on your device, as described in section 3.</li>
              <li>Your locally managed Passkey data.</li>
              <li>The plaintext contents of your vault (passwords, usernames, secure documents, notes, TOTP secrets, identities, cards).</li>
              <li>Websites you visit or credentials you autofill (the extension processes this 100% locally).</li>
              <li>Your browsing history or page content.</li>
            </ul>
          </section>

          <section>
            <h2 id="data-we-process-only-when-you-use-specific-features" className="text-lg font-semibold text-vk-text mt-8 mb-2 scroll-mt-24">3. Data we process (only when you use specific features)</h2>
            <p>
              We do not use advertising cookies or third-party trackers. We count anonymous, aggregate page views with
              Umami, self-hosted on our own servers; it sets no identifying cookie and does not profile you across
              sites. The only personal data we process is data sent to our server when you use one of the following
              features. Two of them also run without a click: vault sync, when your vault saves, and the browser
              extension&apos;s background check, every 5 minutes by default while your vault is unlocked:
            </p>
            <ul className="list-disc pl-6 mt-2 space-y-2">
              <li>
                <strong>Account identity (account address):</strong> VaultKeepR does not connect to an outside signer, and
                no third-party connection session or browser extension prompt is used anywhere in the Service. Your account address is
                computed on your device from your unlock secret (your master password, or your master password
                combined with a 32-byte account key, stretched with Argon2id). The same secret always produces the
                same address, and nobody can compute it without that secret. It is used as your account identifier and
                as the lookup key for your encrypted vault pointer, and it is never linked to your name or email
                address.
              </li>
              <li>
                <strong>Vault sync (IPFS):</strong> if you enable sync, we store a mapping of your public account
                address to the latest IPFS content identifier (CID) and a timestamp. The vault itself is encrypted
                and stored on IPFS: we only keep the pointer, not the data.
              </li>
              <li>
                <strong>Account signatures:</strong> when you read or update your vault pointer, or perform other
                authenticated actions, your device signs a short message with that address and we verify the
                signature to confirm you own it. Signatures are checked and discarded: they are not stored on our
                server. In the browser extension, one such signature is kept on your own device for a limited time
                (24 hours by default, selectable up to 30 days) so background sync can read your pointer
                without unlocking again; it expires automatically.
              </li>
              <li>
                <strong>Smart Account (ERC-4337):</strong> on-chain operations you initiate through your ERC-4337 Smart Account (digital legacy activation, renewal or revocation) are broadcast via third-party bundler relays, with our proxy in front, on the Base network. The public account addresses and transaction calldata are publicly visible on the Base blockchain, in accordance with its decentralized nature. No personal plaintext information is stored on-chain.
              </li>
              <li>
                <strong>Digital Legacy:</strong> if you configure the legacy transfer, we store the inactivity timer state, cooldown, and the beneficiary designations (an email address or an account identifier) you provide. An encrypted envelope is prepared for each beneficiary and stored off the blockchain; the contract keeps a reference and the delays. The envelope is encrypted locally (via ECDH / ECIES using the beneficiary&apos;s public key) before being stored: we store no plaintext secrets.
              </li>
              <li>
                <strong>Email aliases:</strong> if you create forwarding aliases, we store the alias address, your
                real destination email, optional labels, and account linkage in our database so that mail can be
                routed. This is personal data.
              </li>
              <li>
                <strong>Fragmented recovery:</strong> if you use fragmented backup, we store a recovery manifest
                keyed by a hash you provide, with references (CIDs) to encrypted shards. We cannot reconstruct
                your vault without your recovery information.
              </li>
              <li>
                <strong>Premium payments:</strong> payments are handled entirely by Stripe, Apple, or Google Play. We receive only
                a customer identifier and subscription status from the payment processor: we never see your card
                details or billing address.
              </li>
              <li>
                <strong>Secure Documents:</strong> documents are fragmented and encrypted locally before being uploaded to IPFS. We do not have access to your plaintext documents.
              </li>
              <li>
                <strong>Scan tools and Breach Scanner:</strong> all scans operate locally or use k-anonymity to query public breach databases without revealing your passwords.
              </li>
              <li>
                <strong>Contact form:</strong> if you contact us, we receive the information you choose to send.
              </li>
              <li>
                <strong>Cloud storage (S3):</strong> if you use encrypted cloud storage, files are encrypted on your device before upload. We store encrypted blobs keyed by content-addressable identifiers. We cannot read, decrypt, or access your stored files. Storage quotas are enforced based on your subscription plan.
              </li>
              <li>
                <strong>Quick Share:</strong> when you share credentials via Quick Share, an encrypted payload is uploaded with a random identifier. The payload is end-to-end encrypted and automatically expires. We cannot read the shared data.
              </li>
              <li>
                <strong>Terms analysis (TOS):</strong> when the extension detects a Terms of Service or Privacy Policy page, it fetches the public legal text and analyzes it on your device with a small classification model. The model files are downloaded once from our servers. The legal text, and nothing else about the page, is never sent to us or to any third party. No credentials, vault data, or browsing history leaves your browser. Results are displayed locally and are not stored.
              </li>
              <li>
                <strong>Cryptocurrency payments:</strong> if you pay with crypto (BTC, ETH, SOL, USDC), we generate a unique deposit address from an HD wallet. We receive and verify the on-chain transaction. No personal information is collected or required for crypto payments beyond the blockchain transaction itself.
              </li>
            </ul>
          </section>

          <section>
            <h2 id="browser-extension" className="text-lg font-semibold text-vk-text mt-8 mb-2 scroll-mt-24">4. Browser extension</h2>
            <p>
              The extension accesses web pages to detect login fields and fill credentials. <strong>All processing
              is 100% local.</strong> No page content, credentials, browsing data, or autofill activity is ever
              sent to our servers. Network requests happen only for the features you use: vault sync and backup (including
              the extension's background check, every 5 minutes by default while the vault is unlocked), email aliases,
              premium, and Digital Legacy. The terms analysis downloads its classification model from our servers once, and checks for
              a newer version when the analysis starts. The app and the browser extension collect no telemetry.
            </p>
          </section>

          <section>
            <h2 id="decentralised-storage-ipfs-and-public-networks" className="text-lg font-semibold text-vk-text mt-8 mb-2 scroll-mt-24">5. Decentralised storage (IPFS) and public networks</h2>
            <p>
              Content uploaded to IPFS or similar systems may be replicated across nodes and referenced by CIDs. Even
              when encrypted, metadata (timing, size, CID relationships) may be observable. You choose whether to use
              these features and should assess residual risks (e.g. future cryptanalysis, misconfiguration exposing
              keys).
            </p>
          </section>

          <section>
            <h2 id="purposes-and-legal-bases-eea-uk" className="text-lg font-semibold text-vk-text mt-8 mb-2 scroll-mt-24">6. Purposes and legal bases (EEA / UK)</h2>
            <p>
              Where GDPR applies, we rely on appropriate bases such as: performance of a contract (providing the
              Service you request); legitimate interests (security, abuse prevention, product improvement, analytics that
              do not override your rights); and consent where required (e.g. certain cookies or marketing, if offered).
              Payment processing is necessary to perform premium subscriptions.
            </p>
          </section>

          <section>
            <h2 id="retention" className="text-lg font-semibold text-vk-text mt-8 mb-2 scroll-mt-24">7. Retention</h2>
            <p>
              We retain information only as long as needed for the purposes above, legal obligations, dispute
              resolution, and enforcement of agreements. Technical logs may be rolled on a short cycle. Account-linked
              registry data persists until you delete or overwrite it via the product flows. Alias and billing records
              may be retained longer where required for legal or accounting reasons.
            </p>
          </section>

          <section>
            <h2 id="sharing-and-processors" className="text-lg font-semibold text-vk-text mt-8 mb-2 scroll-mt-24">8. Sharing and processors</h2>
            <p>
              We use subprocessors (hosting, database, email delivery, payment, blockchain RPC, IPFS infrastructure,
              error monitoring) who process data on our instructions. We do not sell your personal data. We may disclose
              information if required by law or to protect rights, safety, and integrity of the Service.
            </p>
          </section>

          <section>
            <h2 id="international-transfers" className="text-lg font-semibold text-vk-text mt-8 mb-2 scroll-mt-24">9. International transfers</h2>
            <p>
              Our providers may process data in countries outside your own, including outside the EEA. Where required, we
              use appropriate safeguards (e.g. Standard Contractual Clauses) in agreements with processors.
            </p>
          </section>

          <section>
            <h2 id="your-rights-and-account-deletion" className="text-lg font-semibold text-vk-text mt-8 mb-2 scroll-mt-24">10. Your rights and Account Deletion</h2>
            <p>
              Depending on your location, you may have rights to access, rectify, erase, restrict, or port certain
              personal data, and to object to certain processing. You may withdraw consent where processing is consent-
              based.
            </p>
            <p className="mt-2 font-medium">
              <strong>Account Deletion:</strong> Account deletion is extremely easy and instant. You can delete your account and all associated data with a single click from the Settings menu in the app. No emails or support requests are required to delete your account.
            </p>
            <p className="mt-2">
              To exercise other rights, contact us using the channels on the website or app. You may also lodge a
              complaint with a supervisory authority.
            </p>
          </section>

          <section>
            <h2 id="children" className="text-lg font-semibold text-vk-text mt-8 mb-2 scroll-mt-24">11. Children</h2>
            <p>
              The Service is not directed at children under the age where parental consent is required for data
              processing in your region. We do not knowingly collect personal data from such children.
            </p>
          </section>

          <section>
            <h2 id="changes" className="text-lg font-semibold text-vk-text mt-8 mb-2 scroll-mt-24">12. Changes</h2>
            <p>
              We may update this Privacy Policy. The &quot;Last updated&quot; date will change. For material changes, we
              will provide notice as appropriate. Continued use after the effective date constitutes acceptance unless
              applicable law requires otherwise.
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
              For privacy-related requests or questions, contact us at{" "}
              <a href="mailto:privacy@vaultkeepr.xyz" className="text-vk-accent hover:underline">privacy@vaultkeepr.xyz</a>{" "}
              or through the channels indicated on the main website.
            </p>
          </section>
        </LegalPageShell>);

}