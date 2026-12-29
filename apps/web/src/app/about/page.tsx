import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { APP_NAME } from "@/lib/branding";
import { getSiteOrigin } from "@/lib/siteUrl";
import { BreadcrumbScript } from "@/lib/schema";
import { Lock, Eye, Key, Github, Twitter, Mail, CheckCircle2, Cpu, Globe } from "lucide-react";

import { LegalPageShell } from "@/components/legal/LegalPageShell";

const aboutTitle = `${APP_NAME}: About Us & Security Philosophy`;
const aboutDescription =
  "VaultKeepR is a decentralized, zero-knowledge password manager with no email or account. Meet the team and read the security philosophy behind it.";

export const metadata: Metadata = {
  title: aboutTitle,
  description: aboutDescription,
  alternates: {
    canonical: "/about",
    languages: {
      "x-default": "/about",
      en: "/about",
      fr: "/fr/about"
    }
  },
  openGraph: { images: [{ url: "/opengraph-image" }],
    type: "website",
    alternateLocale: ["fr_FR"],
    locale: "en_US",
    title: aboutTitle,
    description: aboutDescription,
    url: "/about"
  },
  twitter: {
    card: "summary_large_image",
    title: aboutTitle,
    description: aboutDescription
  }
};

export default async function AboutPage() {
  const h = await headers();
  const nonce = h.get("x-nonce") ?? undefined;
  const origin = getSiteOrigin();

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "AboutPage",
    "@id": `${origin}/about#about`,
    name: "About VaultKeepR",
    description:
      "Information about VaultKeepR, its cryptographic mission, security research team, and open-core architecture.",
    url: `${origin}/about`,
    // Reference the Organization declared once in the root layout instead of
    // re-declaring it here: two full definitions under the same @id shipped
    // conflicting `sameAs`/`knownsAbout` sets to validators.
    mainEntity: { "@type": "Organization", "@id": `${origin}/#organization` }
  };

  return (
    <LegalPageShell
      label="About"
      title="VaultKeepR: Decentralized Security. Zero Compromises."
      pageFooter={
        <div className="pt-8 border-t border-vk-border flex flex-wrap gap-4 text-sm text-vk-muted">
          <a href="https://docs.vaultkeepr.xyz/docs" className="text-vk-accent hover:underline">
            Documentation
          </a>
          <Link href="/security" className="text-vk-accent hover:underline">
            Security &amp; Vault Challenge
          </Link>
          <Link href="/privacy" className="text-vk-accent hover:underline">
            Privacy Policy
          </Link>
          <Link href="/terms" className="text-vk-accent hover:underline">
            Terms of Service
          </Link>
        </div>
      }
    >
      <BreadcrumbScript
        nonce={nonce}
        items={[
          { name: "Home", item: "/" },
          { name: "About", item: "/about" }
        ]}
      />
      <script
        type="application/ld+json"
        nonce={nonce}
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <script
        type="application/ld+json"
        nonce={nonce}
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "FAQPage",
            mainEntity: [
              {
                "@type": "Question",
                name: "Why doesn't VaultKeepR require an email address?",
                acceptedAnswer: {
                  "@type": "Answer",
                  text: "VaultKeepR authenticates you with WebAuthn passkeys and on-device cryptography instead of an account. Your identity is a cryptographic key that never leaves your device, so there is no email address to leak, sell, or reset through a support desk."
                }
              },
              {
                "@type": "Question",
                name: "How can my vault be recovered without a master password?",
                acceptedAnswer: {
                  "@type": "Answer",
                  text: "Recovery uses 3-of-5 Shamir Secret Sharing: the master secret is split into five encrypted fragments stored in different places — your device, IPFS, a trusted guardian, an on-chain timelock, and an encrypted relay. Any three fragments reconstruct the vault; no single party, including VaultKeepR, holds enough to unlock it alone."
                }
              },
              {
                "@type": "Question",
                name: "What encryption does VaultKeepR use?",
                acceptedAnswer: {
                  "@type": "Answer",
                  text: "XChaCha20-Poly1305 authenticated encryption with Argon2id key derivation (64 MiB memory, 3 iterations, 4 lanes). Keys are derived and used entirely on your device; only ciphertext is ever stored or synchronized."
                }
              },
              {
                "@type": "Question",
                name: "Is VaultKeepR open source?",
                acceptedAnswer: {
                  "@type": "Answer",
                  text: "Mostly. The cryptographic SDK, the Solidity contracts, the CLI and agent clients, and the browser extension, iOS and Android app sources are open source under MIT. The hosted web app, the managed backend and API, and the enterprise server are not public. The npm SDK packages carry SLSA build provenance; verification steps are in the public SECURITY.md, and the attestation does not cover the apps."
                }
              }
            ]
          })
        }}
      />

      <p className="lead" style={{ marginTop: 0 }}>
          We are building {APP_NAME} to remove the single points of failure in modern identity. That means no central vault to breach, no master password stored on a server, and no forced email signup.
        </p>
        <p>
          In plain terms: your passwords are locked on your own device. We operate no database of user passwords, so there is nothing for an attacker to steal from us.
        </p>

        <section className="mb-16">
          <h2 className="text-2xl font-bold mb-6 text-vk-text">Why We Built VaultKeepR</h2>
          <div className="prose prose-invert max-w-none text-vk-muted space-y-4">
            <p>
              Traditional password managers force users to trust centralized cloud architectures. When central databases are breached, encrypted vaults containing millions of user credentials are exposed to offline brute-force attacks.
            </p>
            <p>
              VaultKeepR replaces central cloud servers with mathematical guarantees: client-side XChaCha20-Poly1305 encryption, memory-hard Argon2id key derivation, decentralized IPFS peer-to-peer synchronization, and threshold Shamir Secret Sharing recovery.
            </p>
          </div>
        </section>

        <section className="mb-16">
                  <h2 className="text-2xl font-bold mb-6 text-vk-text">Core Pillars &amp; Cryptography</h2>
                  <div className="vk-cards" data-stagger>
                    <div className="vk-card vk-reveal">
                      <div className="w-10 h-10 rounded-xl flex items-center justify-center mb-2" style={{ background: "var(--vk-accent-soft)", color: "var(--vk-accent)" }}>
                        <Lock className="w-5 h-5" />
                      </div>
                      <h3>100% Zero-Knowledge</h3>
                      <p>
                        All cryptographic keys are derived strictly in local device memory. Plaintext passwords never touch network interfaces or storage disks unencrypted.
                      </p>
                    </div>

                    <div className="vk-card vk-reveal">
                      <div className="w-10 h-10 rounded-xl flex items-center justify-center mb-2" style={{ background: "var(--vk-accent-soft)", color: "var(--vk-accent)" }}>
                        <Globe className="w-5 h-5" />
                      </div>
                      <h3>Decentralized Storage (IPFS)</h3>
                      <p>
                        Encrypted ciphertext blobs are addressed content-addressed on IPFS and synchronized using Automerge CRDTs, eliminating centralized database targets.
                      </p>
                    </div>

                    <div className="vk-card vk-reveal">
                      <div className="w-10 h-10 rounded-xl flex items-center justify-center mb-2" style={{ background: "var(--vk-accent-soft)", color: "var(--vk-accent)" }}>
                        <Eye className="w-5 h-5" />
                      </div>
                      <h3>No Email, No Tracking</h3>
                      <p>
                        Authentication via WebAuthn biometric passkeys and Account Abstraction (ERC-4337). No email verification, phone numbers, or analytics profiling.
                      </p>
                    </div>

                    <div className="vk-card vk-reveal">
                      <div className="w-10 h-10 rounded-xl flex items-center justify-center mb-2" style={{ background: "var(--vk-accent-soft)", color: "var(--vk-accent)" }}>
                        <Key className="w-5 h-5" />
                      </div>
                      <h3>Shamir Fragmented Recovery</h3>
                      <p>
                        Recovery keys are split into 5 encrypted fragments requiring any 3-of-5 threshold to reconstruct, removing the vulnerability of central password resets.
                      </p>
                    </div>
                  </div>
                </section>

        <section className="mb-16">
          <h2 className="text-2xl font-bold mb-6 text-vk-text">Our Mission</h2>
          <div className="prose prose-invert max-w-none text-vk-muted space-y-4">
            <p>
              The average person now manages dozens of online accounts, and the industry's answer has been to centralize all of those secrets behind one more login. We believe that model is broken. Every centralized vault is a honeypot whose value grows with each user it attracts, and a decade of industry breaches has confirmed the same lesson: data we hold can be stolen; data only you hold cannot.
            </p>
            <p>
              Our mission is to make zero-knowledge architecture the default rather than the premium option. VaultKeepR is free, publishes its clients and SDK as open source, and requires no email address, no phone number, and no personal data of any kind. Your identity on the network is a cryptographic key pair, not a marketing profile.
            </p>
            <p>
              We also believe privacy tools should be verifiable, not merely promised. That is why every cryptographic primitive we ship lives in public repositories under the MIT license, and why our coordinated disclosure program rewards independent scrutiny instead of discouraging it.
            </p>
          </div>
        </section>

        <section className="mb-16">
          <h2 className="text-2xl font-bold mb-6 text-vk-text">Standards We Build Against</h2>
          <div className="prose prose-invert max-w-none text-vk-muted space-y-4">
            <p>
              VaultKeepR does not invent cryptography. Every layer of the product maps to a published, peer-reviewed specification:
            </p>
            <ul className="space-y-2 text-sm">
              <li>
                <a className="text-vk-accent hover:underline" href="https://www.rfc-editor.org/rfc/rfc9106.html" target="_blank" rel="noopener noreferrer">Argon2id (RFC 9106)</a>: memory-hard key derivation, the password-hashing recommendation also cited by the <a className="text-vk-accent hover:underline" href="https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html" target="_blank" rel="noopener noreferrer">OWASP Password Storage Cheat Sheet</a>.
              </li>
              <li>
                <a className="text-vk-accent hover:underline" href="https://datatracker.ietf.org/doc/html/draft-irtf-cfrg-xchacha" target="_blank" rel="noopener noreferrer">XChaCha20-Poly1305</a>: ChaCha20-Poly1305 (<a className="text-vk-accent hover:underline" href="https://www.rfc-editor.org/rfc/rfc8439.html" target="_blank" rel="noopener noreferrer">RFC 8439</a>) with the extended-nonce construction adopted by libsodium, WireGuard, and Signal.
              </li>
              <li>
                <a className="text-vk-accent hover:underline" href="https://www.w3.org/TR/webauthn-2/" target="_blank" rel="noopener noreferrer">WebAuthn Level 2 (W3C Recommendation)</a>: phishing-resistant biometric authentication with hardware-bound credentials.
              </li>
              <li>
                <a className="text-vk-accent hover:underline" href="https://eips.ethereum.org/EIPS/eip-4337" target="_blank" rel="noopener noreferrer">Account Abstraction (ERC-4337)</a>: smart accounts enabling keyless, gasless onboarding on Ethereum L2.
              </li>
              <li>
                <a className="text-vk-accent hover:underline" href="https://pages.nist.gov/800-63-3/sp800-63b.html" target="_blank" rel="noopener noreferrer">NIST SP 800-63B</a>: where the Digital Identity Guidelines discourage SMS recovery and security questions, VaultKeepR goes further: recovery relies on material you hold and on the fragments you configured, never on a support desk.
              </li>
            </ul>
          </div>
        </section>

        <section className="mb-16">
          <h2 className="text-2xl font-bold mb-6 text-vk-text">Transparency &amp; Open Source</h2>
          <div className="prose prose-invert max-w-none text-vk-muted space-y-4">
            <p>
              The SDK cryptography packages, the sync protocol built on Automerge CRDTs, the Solidity contracts, and the client sources (browser extension, iOS, Android, CLI and agent clients) are public under MIT. You can read how keys are derived, how vaults are serialized and encrypted, and what, if anything, leaves your device. The hosted web app, the managed backend and API, and the enterprise server are not public: they live in a private repository and link against the public core.
            </p>
            <p>
              We publish a changelog for every release, coordinate vulnerability disclosure through <a className="text-vk-accent hover:underline" href="/security">our security page</a>, and distribute security rewards through the public Vault Challenge, whose next edition is in preparation rather than live. No independent external code audit has been completed yet; the published scan reports are tool-generated or internal. Independent review is welcome; repeated independent review is the only path to earned trust.
            </p>
          </div>
        </section>

        <section className="mb-16">
          <h2 className="text-2xl font-bold mb-6 text-vk-text">Engineering &amp; Security Team</h2>
          <div className="p-6 rounded-2xl border border-vk-border bg-vk-bg-subtle">
            <p className="text-sm text-vk-muted leading-relaxed mb-4">
              VaultKeepR is founded and led by Justin Lacroix (Founder &amp; CEO), built in the open with an international community of security researchers, distributed-systems engineers, and open-source contributors with backgrounds in applied cryptography, WebAuthn standards, and peer-to-peer protocols. The roadmap is public, the discussions are public, and the clients and cryptography core are public.
            </p>
            <div className="flex flex-wrap gap-4 pt-4 border-t border-vk-border">
              <a
                href="https://github.com/VaultKeepR"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-sm text-vk-text hover:text-vk-accent transition-colors"
              >
                <Github className="w-4 h-4" />
                GitHub Repositories
              </a>
              <a
                href="https://twitter.com/vaultkeepr_xyz"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-sm text-vk-text hover:text-vk-accent transition-colors"
              >
                <Twitter className="w-4 h-4" />
                @vaultkeepr_xyz
              </a>
              <a
                href="mailto:security@vaultkeepr.xyz"
                className="inline-flex items-center gap-2 text-sm text-vk-text hover:text-vk-accent transition-colors"
              >
                <Mail className="w-4 h-4" />
                security@vaultkeepr.xyz
              </a>
            </div>
          </div>
        </section>

        <section className="mb-16">
          <h2 className="text-2xl font-bold mb-6 text-vk-text">Frequently Asked Questions</h2>
          <div className="vk-faq" data-stagger>
            <details className="vk-reveal">
              <summary>Why doesn&apos;t VaultKeepR require an email address?</summary>
              <div className="vk-faq-a">
                VaultKeepR authenticates you with WebAuthn passkeys and on-device cryptography instead of an account. Your identity is a cryptographic key that never leaves your device, so there is no email address to leak, sell, or reset through a support desk.
              </div>
            </details>
            <details className="vk-reveal">
              <summary>How can my vault be recovered without a master password?</summary>
              <div className="vk-faq-a">
                Recovery uses 3-of-5 Shamir Secret Sharing: the master secret is split into five encrypted fragments stored in different places — your device, IPFS, a trusted guardian, an on-chain timelock, and an encrypted relay. Any three fragments reconstruct the vault; no single party, including VaultKeepR, holds enough to unlock it alone.
              </div>
            </details>
            <details className="vk-reveal">
              <summary>What encryption does VaultKeepR use?</summary>
              <div className="vk-faq-a">
                XChaCha20-Poly1305 authenticated encryption with Argon2id key derivation (64 MiB memory, 3 iterations, 4 lanes). Keys are derived and used entirely on your device; only ciphertext is ever stored or synchronized.
              </div>
            </details>
            <details className="vk-reveal">
              <summary>Is VaultKeepR open source?</summary>
              <div className="vk-faq-a">
                Mostly. The cryptographic SDK, the Solidity contracts, the CLI and agent clients, and the browser extension, iOS and Android app sources are open source under MIT. The hosted web app, the managed backend and API, and the enterprise server are not public. The npm SDK packages carry SLSA build provenance; verification steps are in the public SECURITY.md, and the attestation does not cover the apps.
              </div>
            </details>
          </div>
        </section>

        </LegalPageShell>
  );
}
