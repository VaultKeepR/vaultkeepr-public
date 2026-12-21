import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { APP_NAME } from "@/lib/branding";
import { BreadcrumbScript } from "@/lib/schema";
import { LegalLanguageSwitch } from "@/components/legal/LegalLanguageSwitch";
import { getPublicSecurityEmail } from "@/lib/securityContact";
import { LegalPageShell } from "@/components/legal/LegalPageShell";

export const metadata: Metadata = {
  title: `Security & Vulnerability Disclosure | ${APP_NAME}`,
  description:
    "Responsible security disclosure policy, Vault Challenge rewards, and cryptographic standards protecting VaultKeepR.",
  alternates: { canonical: "/security", languages: { "x-default": "/security", en: "/security", fr: "/fr/security" } },
  openGraph: { images: [{ url: "/opengraph-image" }],
    type: "website",
    alternateLocale: ["fr_FR"],
    locale: "en_US",
    title: `Security & Vulnerability Disclosure | ${APP_NAME}`,
    description:
      "Responsible security disclosure policy, Vault Challenge rewards, and cryptographic standards protecting VaultKeepR.",
    url: "/security"
  },
  twitter: {
    card: "summary_large_image",
    title: `Security & Vulnerability Disclosure | ${APP_NAME}`,
    description:
      "Responsible security disclosure policy, Vault Challenge rewards, and cryptographic standards protecting VaultKeepR."
  }
};

export default async function SecurityPage() {
  const h = await headers();
  const nonce = h.get("x-nonce") ?? undefined;
  const securityEmail = getPublicSecurityEmail();

  return (
    <LegalPageShell
      label="Security"
      title="Security"
      updated="Last updated: May 2026"
      headExtra={<LegalLanguageSwitch enPath="/security" frPath="/fr/security" current="en" />}
      pageFooter={
        <p className="mt-12 pt-6 border-t border-vk-border text-sm text-vk-muted">
          <Link href="/privacy" className="text-vk-accent hover:underline mr-4">
            Privacy Policy
          </Link>
          <Link href="/terms" className="text-vk-accent hover:underline mr-4">
            Terms of Service
          </Link>
          <a href="https://docs.vaultkeepr.xyz/docs" className="text-vk-accent hover:underline mr-4">
            Documentation
          </a>
        </p>
      }
    >
      <BreadcrumbScript
        nonce={nonce}
        items={[
        { name: "Home", item: "/" },
        { name: "Security", item: "/security" }]
        } />

          <p className="lead">
            VaultKeepR is a zero-knowledge password manager: your vault is encrypted on your device with
            XChaCha20-Poly1305 before any synchronization, and no email address or account is required. This page
            documents the cryptographic standards, the defense-in-depth choices and the vulnerability disclosure
            process behind those claims.
          </p>

          <section>
            <h2 className="text-lg font-semibold text-vk-text mt-8 mb-2">Reporting a vulnerability</h2>
            <p>
              Please <strong>do not</strong> open a public issue for undisclosed security vulnerabilities. We treat
              reports in good faith seriously.
            </p>
            {securityEmail ?
            <p>
                Contact:{" "}
                <a href={`mailto:${securityEmail}?subject=${encodeURIComponent(`Security report | ${APP_NAME}`)}`}>
                  {securityEmail}
                </a>
                .
              </p> :

            <p>
                Use the contact channels described in our{" "}
                <Link href="/privacy" className="text-vk-accent hover:underline">
                  Privacy Policy
                </Link>{" "}
                (section Contact) or the website operator for this deployment.
              </p>
            }
            <p>
              To encrypt your report, use our public PGP key for <code>{securityEmail ?? "security@vaultkeepr.xyz"}</code>{" "}
              (fingerprint <code className="break-all">C3B9 0A94 7B7E F1BF BEF5 6BD9 E4A2 D06E 0A66 29B7</code>):{" "}
              <a href="/security.asc" className="text-vk-accent hover:underline" download>download the key</a>{" "}
              or fetch <code>https://vaultkeepr.xyz/security.asc</code>.
            </p>
            <p>
              Include the affected surface (web app, extension, API, cryptography), a short description, and reproduction
              steps if possible. For the open-source repository, see also <code>SECURITY.md</code> at the project root.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-vk-text mt-8 mb-2">Scope</h2>
            <p>Examples of in-scope topics:</p>
            <ul className="list-disc pl-6 mt-2 space-y-1">
              <li>Vault encryption, key derivation, or serialization in client code and shared libraries.</li>
              <li>Account Abstraction identity, account address derivation, delegations, or abuse of sync / vault-CID APIs.</li>
              <li>Browser extension isolation, content scripts, or messaging boundaries.</li>
              <li>Server-side handling of ciphertext, signatures, or metadata that could weaken user security.</li>
              <li>Protocols and smart contracts governing asset ownership and recovery.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-vk-text mt-8 mb-2">What to expect</h2>
             <p>
              We aim to acknowledge receipt within 48 hours. There is no standing bounty
              for reports sent by email: security rewards are distributed through the
              public Vault Challenge. The first edition has ended; the next one is in
              preparation, with a pool that grows as the challenge runs. Follow our
              public channels for the launch announcement. Confirmed reports are
              credited in the public changelog, by name or handle with your consent.
            </p>
            <p className="mt-2">
              Audit status, stated plainly: no independent external code audit has been
              completed yet. The scan reports published in the public repository are
              tool-generated or produced internally; an external audit, if commissioned,
              will be published there with the auditor&apos;s consent.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-vk-text mt-8 mb-2">Coordinated disclosure process</h2>
            <p>
              Every report follows the same lifecycle so that you always know where your
              submission stands and what happens next:
            </p>
            <ol className="list-decimal pl-6 mt-2 space-y-1">
              <li><strong>Intake.</strong> You send a description of the issue by email. Acknowledgment is sent within 48 hours.</li>
              <li><strong>Triage.</strong> The report is reproduced and assessed for impact (which surfaces are affected, whether ciphertext or keys could ever be exposed client-side).</li>
              <li><strong>Remediation.</strong> A patch is developed. Critical issues are prioritized and shipped ahead of any scheduled release.</li>
              <li><strong>Release.</strong> Clients are updated across all platforms (extension, iOS, Android), and the fix is documented in the public changelog.</li>
              <li><strong>Publication.</strong> Once a fixed version is deployed, coordinated publication of your findings is welcome. With your consent, we credit reporters by name or handle.</li>
            </ol>
            <p className="mt-2">
              We will never take legal action against good-faith research that respects this
              process, user privacy, and system availability (safe harbor).
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-vk-text mt-8 mb-2">Cryptographic standards</h2>
            <p>
              The password manager is built on a small set of modern, well-studied
              primitives, derived client-side only:
            </p>
            <ul className="list-disc pl-6 mt-2 space-y-1">
              <li><strong>Vault encryption:</strong> XChaCha20-Poly1305 authenticated encryption with a random 192-bit nonce per operation, implemented on top of the audited <code>@noble</code> library family.</li>
              <li><strong>Key derivation:</strong> Argon2id (time cost 3, memory cost 64 MiB, parallelism 4) maps your credentials to encryption keys locally. The parameters are stored alongside exported backups so older archives stay verifiable.</li>
              <li><strong>Integrity:</strong> HMAC-SHA256 is used where keyed authentication complements AEAD sealing.</li>
              <li><strong>Identity:</strong> Account addresses are derived with secp256k1 elliptic-curve cryptography (ECIES-style encryption where secrets travel to devices).</li>
              <li><strong>Fragmented recovery:</strong> an optional Shamir secret sharing scheme, configured before a loss with a backup password, splits a recovery secret into independent fragments kept apart, so losing one device or location does not compromise or lock out the vault.</li>
              <li><strong>Passwordless login:</strong> WebAuthn passkeys with the PRF extension derive key material inside platform authenticators (Face ID, Touch ID, Windows Hello) instead of storing a reusable master password.</li>
            </ul>
            <p className="mt-2">
              A deep-dive into each layer lives in our{" "}
              <a href="https://docs.vaultkeepr.xyz/docs" className="text-vk-accent hover:underline">
                technical documentation
              </a>
              , including how ciphertext blobs are addressed on decentralized storage without
              leaking metadata. For a plain-language introduction, read{" "}
              <Link href="/blog/what-is-zero-knowledge-encryption" className="text-vk-accent hover:underline">
                what zero-knowledge encryption actually means
              </Link>.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-vk-text mt-8 mb-2">Defense in depth</h2>
            <p>
              Beyond the cryptographic core, several layers reduce the blast radius of
              potential bugs:
            </p>
            <ul className="list-disc pl-6 mt-2 space-y-1">
              <li>Clients render a strict Content-Security-Policy with per-request nonces; scripts must be explicitly allow-listed.</li>
              <li>The browser extension separates privileged logic from content scripts, minimizing the surface reachable by web pages.</li>
              <li>Servers receive ciphertext and account signatures: never plaintext credentials: so infrastructure compromise does not translate into vault compromise.</li>
              <li>Security headers (HSTS, frame protection, referrer policy) are enforced on every response.</li>
              <li>A phishing blocklist bundled into the build warns before autofilling on known-malicious domains; it never sends user data anywhere at runtime.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-vk-text mt-8 mb-2">Out of scope</h2>
            <p>
              To focus effort where it protects users most, the following are generally
              considered outside the reward scope:
            </p>
            <ul className="list-disc pl-6 mt-2 space-y-1">
              <li>Attacks requiring physical access to an unlocked device.</li>
              <li>Social engineering of users or staff (phishing them into revealing their own recovery data).</li>
              <li>Missing rate limiting without demonstrated resource or security impact.</li>
              <li>Reports about outdated library versions without a working exploit path.</li>
              <li>Automated scanner output without a concrete proof of concept.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-vk-text mt-8 mb-2">Frequently asked questions</h2>
            <dl className="space-y-4 mt-2">
              <div>
                <dt className="font-medium text-vk-text">Can {APP_NAME} employees read my passwords?</dt>
                <dd className="mt-1">No. Encryption and decryption happen on your device with keys that never leave it in plaintext form. Sync relays handle sealed ciphertext only.</dd>
              </div>
              <div>
                <dt className="font-medium text-vk-text">Do I need a master password?</dt>
                <dd className="mt-1">You choose your authentication model: a WebAuthn passkey with PRF-derived keys, or your own passphrase hardened through Argon2id. Both paths keep key material local.</dd>
              </div>
              <div>
                <dt className="font-medium text-vk-text">Is the code open source?</dt>
                <dd className="mt-1">Mostly: the client sources (browser extension, iOS, Android, CLI and agent clients) and the core vault libraries are published under MIT in the public repository, which means claims about the cryptography can be checked independently rather than taken on trust. The hosted web app, the backend and API, and the enterprise server are not public.</dd>
              </div>
              <div>
                <dt className="font-medium text-vk-text">Where should I send sensitive reports?</dt>
                <dd className="mt-1">To the disclosure email listed above, not to public GitHub issues. If you cannot use email, use the contact channel referenced in the Privacy Policy.</dd>
              </div>
            </dl>
          </section>
    </LegalPageShell>);

}