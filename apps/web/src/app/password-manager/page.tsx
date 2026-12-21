import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { APP_NAME } from "@/lib/branding";
import { getSiteOrigin } from "@/lib/siteUrl";
import { BreadcrumbScript } from "@/lib/schema";
import { GUIDE_PUBLISHED, GUIDE_UPDATED } from "@/lib/seoDates";
import { Lock, Database, KeyRound, RefreshCcw, EyeOff, CheckCircle2, XCircle } from "lucide-react";

import { LandingHeader } from "@/components/landing/LandingHeader";
import { LandingFooter } from "@/components/landing/LandingFooter";
import { Faq } from "@/components/landing/Faq";

export const metadata: Metadata = {
  title: `Password Manager: The Complete 2026 Guide | ${APP_NAME}`,
  description:
    "What a password manager is, how the encryption works, cloud vs self-hosted vs decentralized architectures, and how to choose one. A complete, standards-based guide.",
  alternates: {
    canonical: "/password-manager",
    languages: {
      "x-default": "/password-manager",
      en: "/password-manager",
      fr: "/fr/gestionnaire-mots-de-passe"
    }
  },
  openGraph: { images: [{ url: "/opengraph-image" }],
    type: "website",
    alternateLocale: ["fr_FR"],
    locale: "en_US",
    title: `Password Manager: The Complete 2026 Guide | ${APP_NAME}`,
    description:
      "What a password manager is, how the encryption works, cloud vs self-hosted vs decentralized architectures, and how to choose one.",
    url: "/password-manager"
  },
  twitter: {
    card: "summary_large_image",
    title: `Password Manager: The Complete 2026 Guide | ${APP_NAME}`,
    description:
      "What a password manager is, how the encryption works, cloud vs self-hosted vs decentralized architectures, and how to choose one."
  }
};

const faqItems = [
  {
    q: "What is a password manager, in simple terms?",
    a: "A password manager is an encrypted vault that generates, stores, and fills your login credentials so you only ever memorize one master secret. The vault is encrypted on your device with a key derived from your master password, and only ciphertext ever leaves your device."
  },
  {
    q: "Are password managers safe?",
    a: "Reputable password managers are dramatically safer than reusing passwords. The critical question is the architecture: a zero-knowledge manager encrypts everything client-side before storage, so even the vendor cannot read your vault. Verify the encryption standard (AES-256 or XChaCha20-Poly1305), the key derivation function (Argon2id preferred), and whether the security model is documented and auditable."
  },
  {
    q: "What happens if the password manager company is hacked?",
    a: "With a zero-knowledge design, an attacker would only steal encrypted blobs that are useless without your master key: provided the key derivation is memory-hard (Argon2id) and your master password is strong. With architectures that hold decryption capability or email-based reset paths, the blast radius is larger. That distinction is the single most important one when comparing managers."
  },
  {
    q: "What is a zero-knowledge password manager?",
    a: "A zero-knowledge manager is architected so the service provider has no technical ability to read your data: keys are derived on your device, encryption happens before anything is stored, and recovery mechanisms are designed so no single party can reconstruct your vault. The company holds ciphertext, never plaintext."
  },
  {
    q: "Should I use a free or paid password manager?",
    a: "Free tiers of reputable managers cover the essentials for a single device type. Paid plans add cross-device sync, secure storage for documents and TOTP codes, and advanced recovery. Decide based on how many devices you use and whether you need encrypted document backup: not on price alone."
  },
  {
    q: "Can password managers be used with passkeys?",
    a: "Yes. Modern managers increasingly store and fill WebAuthn passkeys alongside passwords. Passkeys bound to your device hardware are phishing-resistant by design (W3C WebAuthn recommendation), and the two approaches are complementary: a password manager covers legacy logins while passkeys cover services that support FIDO2."
  },
  {
    q: "How do I migrate from my browser's password storage?",
    a: "Export your passwords to a CSV file from Chrome, Safari, or Edge settings, then import that file into your new manager: the import happens locally and the file should be deleted immediately afterward. Dedicated migration guides exist for every major manager, including step-by-step instructions for moving from Bitwarden, LastPass, or 1Password."
  },
  {
    q: "What is the most important feature to look for?",
    a: "The encryption and key-derivation design, because everything else is built on it. Look for client-side encryption with a modern cipher (XChaCha20-Poly1305 or AES-256), Argon2id key derivation per RFC 9106, and a recovery model that cannot bypass your master secret: such as fragmented secret sharing rather than email resets."
  },
  {
    q: "Do password managers work offline?",
    a: "The best ones do. A local-first or decentralized manager keeps an encrypted copy on your device, so you can read and fill credentials without connectivity and changes sync later. Purely cloud-dependent managers stop working when their servers do: a single point of failure worth checking before you commit."
  },
  {
    q: "Is it safe to store TOTP 2FA codes in a password manager?",
    a: "Storing TOTP codes in an encrypted vault is considerably safer than SMS one-time codes, which are vulnerable to SIM swapping. The main trade-off is concentration of risk: your vault then holds both factors. Mitigate it with a strong master password, hardware-bound passkey authentication, and a recovery design like Shamir secret sharing that requires multiple fragments."
  }
];

export default async function PasswordManagerPage() {
  const h = await headers();
  const nonce = h.get("x-nonce") ?? undefined;
  const origin = getSiteOrigin();

  const articleJsonLd = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "Article",
    "@id": `${origin}/password-manager#article`,
    mainEntityOfPage: `${origin}/password-manager`,
    headline: "Password Managers: Everything You Need to Know in 2026",
    description:
      "What a password manager is, how the encryption works, cloud vs self-hosted vs decentralized architectures, and how to choose one.",
    inLanguage: "en-US",
    datePublished: GUIDE_PUBLISHED,
    dateModified: GUIDE_UPDATED,
    author: {
      "@type": "Person",
      "@id": `${origin}/#founder`,
      name: "Justin Lacroix",
      jobTitle: "Founder & CEO",
      url: `${origin}/about`
    },
    publisher: { "@id": `${origin}/#organization` }
  });

  const faqJsonLd = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqItems.map((item) => ({
      "@type": "Question",
      name: item.q,
      acceptedAnswer: { "@type": "Answer", text: item.a }
    }))
  });

  return (
    <main id="main-content" tabIndex={-1} className="min-h-screen bg-background text-vk-text">
      <LandingHeader />

      <BreadcrumbScript
        nonce={nonce}
        items={[
          { name: "Home", item: "/" },
          { name: "Password Manager Guide", item: "/password-manager" }
        ]}
      />
      <script
        type="application/ld+json"
        nonce={nonce}
        dangerouslySetInnerHTML={{ __html: faqJsonLd }}
      />
      <script
        type="application/ld+json"
        nonce={nonce}
        dangerouslySetInnerHTML={{ __html: articleJsonLd }}
      />

      <article className="mx-auto max-w-3xl px-4 sm:px-6 py-12 sm:py-20">
        <h1 className="text-3xl sm:text-5xl font-black tracking-tight">
          Password Managers: Everything You Need to Know in 2026
        </h1>
        <p className="mt-6 text-lg text-vk-text leading-relaxed">
          VaultKeepR is a zero-knowledge password manager that encrypts your vault on your device and asks for no
          email address and no account. It stores only ciphertext, syncs through IPFS or a node you run, and ships
          open-source clients for Chrome, iOS and Android.
        </p>
        <p className="mt-3 text-sm text-vk-muted">
          By Justin Lacroix · Last updated October 7, 2026
        </p>
        <p className="mt-6 text-lg text-vk-muted leading-relaxed">
          You have dozens of online accounts. Reusing passwords across them turns a single breach anywhere into a
          compromise everywhere: credential stuffing works precisely because humans reuse secrets. A password
          manager fixes the root cause by generating, storing, and filling unique credentials for every service.
          This guide explains how they work under the hood, which architectures exist, what actually matters when
          choosing one, and how to migrate in an afternoon.
        </p>

        <div className="prose prose-invert max-w-none text-vk-muted space-y-4 mt-10">
          <h2 className="text-2xl font-bold text-vk-text pt-6">What Is a Password Manager?</h2>
          <p>
            A password manager is an encrypted vault for your digital credentials. It performs three jobs: it
            <strong> generates</strong> high-entropy passwords you could never memorize, it <strong>stores</strong> them
            in an encrypted database, and it <strong>fills</strong> them into login forms so you never type them
            manually. You authenticate to the vault with one master secret: a strong password, a hardware-bound
            passkey, or both.
          </p>
          <p>
            The security argument is asymmetry. With reuse, one compromised site leaks a credential that unlocks
            your email, your bank, and your cloud storage. With a manager, the same breach leaks a password that
            works nowhere else. NIST&apos;s Digital Identity Guidelines (
            <a className="text-vk-accent hover:underline" href="https://pages.nist.gov/800-63-3/sp800-63b.html" target="_blank" rel="noopener noreferrer">SP 800-63B</a>)
            have pushed the industry toward exactly this model: unique, high-entropy, machine-generated secrets
            verified server-side without arbitrary composition rules.
          </p>

          <h2 className="text-2xl font-bold text-vk-text pt-6">How Password Managers Actually Work</h2>
          <p>
            Every credible manager follows the same cryptographic skeleton, and understanding it tells you 90% of
            what you need to evaluate one:
          </p>
          <ul className="list-disc pl-6 space-y-2">
            <li>
              <strong>Key derivation.</strong> Your master password is never stored: it is fed through a
              memory-hard key derivation function such as <strong>Argon2id</strong> (
              <a className="text-vk-accent hover:underline" href="https://www.rfc-editor.org/rfc/rfc9106.html" target="_blank" rel="noopener noreferrer">RFC 9106</a>)
              to produce the encryption key. Memory-hardness is what makes offline brute-force attacks
              economically painful, and it is the parameter the{" "}
              <a className="text-vk-accent hover:underline" href="https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html" target="_blank" rel="noopener noreferrer">OWASP Password Storage Cheat Sheet</a>{" "}
              tells you to tune.
            </li>
            <li>
              <strong>Client-side encryption.</strong> The vault is encrypted on your device: with AES-256 or the
              extended-nonce <strong>XChaCha20-Poly1305</strong> construction (
              <a className="text-vk-accent hover:underline" href="https://www.rfc-editor.org/rfc/rfc8439.html" target="_blank" rel="noopener noreferrer">RFC 8439</a> and its{" "}
              <a className="text-vk-accent hover:underline" href="https://datatracker.ietf.org/doc/html/draft-irtf-cfrg-xchacha" target="_blank" rel="noopener noreferrer">XChaCha20 extension</a>)
              before any byte is written to disk or sent over the network.
            </li>
            <li>
              <strong>Ciphertext-only storage.</strong> Whatever the backend holds: cloud buckets, self-hosted
              servers, or a peer-to-peer network: is opaque ciphertext. If the design is truly zero-knowledge,
              there is no server-side decryption capability to subpoena, breach, or misuse.
            </li>
            <li>
              <strong>Recovery.</strong> The weakest link of every design. Email resets, security questions, and
              SMS codes are all bypass paths that contradict the zero-knowledge promise; threshold schemes such as
              Shamir Secret Sharing (3-of-5 fragments) keep recovery human-possible without creating a master
              backdoor.
            </li>
          </ul>

          <h2 className="text-2xl font-bold text-vk-text pt-6">The Three Architectures: Cloud, Self-Hosted, Decentralized</h2>
          <div className="grid sm:grid-cols-3 gap-4 not-prose py-2">
            <div className="p-4 rounded-xl border border-vk-border bg-vk-bg-subtle">
              <Database className="w-5 h-5 text-vk-accent mb-2" />
              <h3 className="font-bold text-vk-text text-sm mb-1">Cloud vault</h3>
              <p className="text-xs text-vk-muted leading-relaxed">
                Your encrypted vault is replicated on the vendor&apos;s servers. Convenient sync, but availability and
                trust concentrate in one company: and in its data-center providers.
              </p>
            </div>
            <div className="p-4 rounded-xl border border-vk-border bg-vk-bg-subtle">
              <RefreshCcw className="w-5 h-5 text-vk-accent mb-2" />
              <h3 className="font-bold text-vk-text text-sm mb-1">Self-hosted</h3>
              <p className="text-xs text-vk-muted leading-relaxed">
                You run the sync server yourself. Maximum control, full responsibility: backups, uptime, and
                patching become your problem: and a failed home server is data loss.
              </p>
            </div>
            <div className="p-4 rounded-xl border border-vk-border bg-vk-bg-subtle">
              <EyeOff className="w-5 h-5 text-vk-accent mb-2" />
              <h3 className="font-bold text-vk-text text-sm mb-1">Decentralized</h3>
              <p className="text-xs text-vk-muted leading-relaxed">
                Ciphertext is content-addressed on a peer-to-peer network such as IPFS. No central honeypot exists,
                and your vault stays reachable even if the vendor disappears.
              </p>
            </div>
          </div>
          <p>
            Cloud architectures dominate because sync is easy, but they bundle two distinct promises: &ldquo;we
            can&apos;t read your vault&rdquo; and &ldquo;our servers will always be up.&rdquo; The first is a
            cryptography question you can verify; the second is a business question you cannot control. Decentralized
            designs separate them: persistence comes from the network, not from any single company&apos;s survival.
          </p>

          <h2 className="text-2xl font-bold text-vk-text pt-6">Zero-Knowledge, Explained Without Math</h2>
          <p>
            &ldquo;Zero-knowledge&rdquo; is not marketing when the architecture enforces it. The test is simple:
            <strong> could the provider read your vault if it wanted to: or was legally compelled to?</strong> If
            keys are derived only on your device, if encryption happens before storage, and if no reset path can
            reconstruct your key, then the answer is no, and the provider&apos;s servers hold nothing but noise.
          </p>
          <p>
            The implications run in both directions. You get breach-resilience by construction. But you also get
            real responsibility: there is no &ldquo;forgot my master password&rdquo; form that secretly regenerates
            your key, because such a form would break the entire property. This is why serious zero-knowledge
            products invest in recovery designs: fragmented secret sharing, hardware passkeys, on-chain
            smart-account guards: instead of email loops.
          </p>

          <h2 className="text-2xl font-bold text-vk-text pt-6">How to Choose: The 10-Point Checklist</h2>
          <ul className="list-none pl-0 space-y-2">
            {[
              "Client-side encryption with a modern cipher (XChaCha20-Poly1305 or AES-256-GCM).",
              "Argon2id key derivation, with published parameters (memory cost matters as much as iterations).",
              "A documented recovery model that cannot bypass your master secret.",
              "Open-source clients, or at minimum an auditable cryptography core.",
              "Passkey/WebAuthn support for phishing-resistant login.",
              "Offline access to your vault: check what happens when the vendor is down.",
              "TOTP 2FA support and breach monitoring, if you want one tool for both jobs.",
              "Cross-platform coverage: browser extension, mobile apps, autofill quality.",
              "Export in an open format: you should be able to leave at any time.",
              "A public security disclosure policy and bug bounty."
            ].map((item) => (
              <li key={item} className="flex gap-2 items-start">
                <CheckCircle2 className="w-4 h-4 text-vk-accent mt-0.5 shrink-0" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
          <p>
            Price is not on the list on purpose. A free manager that satisfies the cryptography and recovery points
            beats a paid one that fails them. What you pay for is typically sync across devices, encrypted document
            storage, and larger vault capacities.
          </p>

          <h2 className="text-2xl font-bold text-vk-text pt-6">Features That Matter in 2026</h2>
          <p>
            <strong>Passkeys are the headline change.</strong> The W3C WebAuthn standard (
            <a className="text-vk-accent hover:underline" href="https://www.w3.org/TR/webauthn-2/" target="_blank" rel="noopener noreferrer">Level 2</a>)
            replaced shared secrets with device-bound public-key credentials that cannot be phished. Account
            Abstraction (<a className="text-vk-accent hover:underline" href="https://eips.ethereum.org/EIPS/eip-4337" target="_blank" rel="noopener noreferrer">ERC-4337</a>)
            extends the same idea to on-chain identity: no email signup, no seed-phrase ceremony, gas fees
            sponsored by the service. A manager that natively stores and fills passkeys covers both the legacy web
            and the emerging one.
          </p>
          <p>
            Beyond that: breach scanning against known credential dumps, per-vault TOTP generation, emergency
            access with time locks, and: increasingly: <strong>decentralized availability</strong>, so your vault
            survives even the bankruptcy of the vendor you trusted with the ciphertext.
          </p>

          <h2 className="text-2xl font-bold text-vk-text pt-6">Myths Worth Retiring</h2>
          <ul className="list-none pl-0 space-y-3">
            <li className="flex gap-2 items-start">
              <XCircle className="w-4 h-4 text-vk-accent mt-0.5 shrink-0" />
              <span><strong>&ldquo;A password manager is a single point of failure.&rdquo;</strong> Your email is: and reusing passwords makes every site the same failure. A zero-knowledge vault with memory-hard KDF and fragmented recovery concentrates convenience, not catastrophic risk.</span>
            </li>
            <li className="flex gap-2 items-start">
              <XCircle className="w-4 h-4 text-vk-accent mt-0.5 shrink-0" />
              <span><strong>&ldquo;Browsers already do this.&rdquo;</strong> Browser storage syncs through an account tied to your email, historically lacked hardened KDFs, and does nothing for identities, TOTP, or secure notes. It is better than reuse; it is not a vault.</span>
            </li>
            <li className="flex gap-2 items-start">
              <XCircle className="w-4 h-4 text-vk-accent mt-0.5 shrink-0" />
              <span><strong>&ldquo;Open-source means secure automatically.&rdquo;</strong> Openness enables verification; it does not replace it. The code is reviewable, the protocols are published standards, and there is a live disclosure program.</span>
            </li>
          </ul>

          <h2 className="text-2xl font-bold text-vk-text pt-6">Migrating Is an Afternoon, Not a Project</h2>
          <p>
            Every mainstream manager and browser exports to CSV, and every serious manager imports from those
            formats. Export, import locally, verify a few entries, delete the CSV. Step-by-step instructions exist
            for the common paths: see our{" "}
            <Link className="text-vk-accent hover:underline" href="/migrate">migration guides</Link> for managers like
            Bitwarden, LastPass, 1Password, and more, and our{" "}
            <Link className="text-vk-accent hover:underline" href="/compare">side-by-side comparisons</Link> if you
            are still deciding.
          </p>

          <h2 className="text-2xl font-bold text-vk-text pt-6">Why {APP_NAME} Exists</h2>
          <p>
            {APP_NAME} was built on a simple wager: the guarantees that matter: client-side{" "}
            <strong>XChaCha20-Poly1305</strong> encryption, <strong>Argon2id</strong> derivation, decentralized{" "}
            <strong>IPFS</strong> storage, <strong>Shamir 3-of-5</strong> recovery, and passkey authentication with
            no email anywhere in the flow: should be the free, open-source default, not an enterprise upsell. If
            that architecture matches what you are looking for, you can{" "}
            <Link className="text-vk-accent hover:underline" href="/download">download VaultKeepR</Link> and import
            your existing vault in minutes, or read how it compares in detail on our{" "}
            <Link className="text-vk-accent hover:underline" href="/compare">comparisons page</Link>.
          </p>

          <h2 className="text-2xl font-bold text-vk-text pt-6">Frequently Asked Questions</h2>
        </div>

                <Faq items={faqItems.map((item) => ({ question: item.q, answer: item.a }))} linkLabel="Direct link to this question" />

        <div className="mt-12 pt-6 border-t border-vk-border text-sm text-vk-muted flex flex-wrap gap-4">
          <Link href="/self-hosted" className="text-vk-accent hover:underline">Self-hosted with your own node</Link>
          <Link href="/zero-knowledge" className="text-vk-accent hover:underline">Zero-knowledge, explained</Link>
          <Link href="/compare" className="text-vk-accent hover:underline">Compare managers</Link>
          <Link href="/migrate" className="text-vk-accent hover:underline">Migration guides</Link>
          <Link href="/pricing" className="text-vk-accent hover:underline">Pricing</Link>
          <Link href="/forgot-password" className="text-vk-accent hover:underline">Account recovery guides</Link>
          <Link href="https://blog.vaultkeepr.xyz" className="text-vk-accent hover:underline">Blog</Link>
        </div>
      </article>

      <LandingFooter />
    </main>
  );
}
