import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { APP_NAME } from "@/lib/branding";
import { BreadcrumbScript } from "@/lib/schema";
import { EyeOff, Key, Lock, ShieldCheck, AlertTriangle, CheckCircle2 } from "lucide-react";

import { LandingHeader } from "@/components/landing/LandingHeader";
import { LandingFooter } from "@/components/landing/LandingFooter";
import { Faq } from "@/components/landing/Faq";

// Cible SEO : zero knowledge password manager — 1 900/mois, KD 23 (DataForSEO 11/11/2026)

export const metadata: Metadata = {
  title: `Zero-Knowledge Password Manager, Explained | ${APP_NAME}`,
  description:
    "A zero knowledge password manager explained by its code: XChaCha20-Poly1305, Argon2id, HMAC-SHA256 commitments, and what the server never sees.",
  alternates: {
    canonical: "/zero-knowledge"
  },
  openGraph: { images: [{ url: "/opengraph-image" }],
    type: "website",
    locale: "en_US",
    title: `Zero-Knowledge Password Manager, Explained | ${APP_NAME}`,
    description:
      "A zero knowledge password manager explained by its code: XChaCha20-Poly1305, Argon2id, HMAC-SHA256 commitments, and what the server never sees.",
    url: "/zero-knowledge"
  },
  twitter: {
    card: "summary_large_image",
    title: `Zero-Knowledge Password Manager, Explained | ${APP_NAME}`,
    description:
      "A zero knowledge password manager explained by its code: XChaCha20-Poly1305, Argon2id, HMAC-SHA256 commitments, and what the server never sees."
  }
};

const faqItems = [
  {
    q: "What is zero knowledge encryption?",
    a: "Zero knowledge encryption is an architecture, not a feature toggle. Keys are derived on your device from your master secret, data is encrypted before it leaves your device, and the storage provider only ever receives ciphertext plus a content address. The provider can store, replicate, and serve your data without ever being able to read it. In VaultKeepR that means XChaCha20-Poly1305 encryption with Argon2id key derivation (time cost 3, memory cost 64 MiB, parallelism 4), all executed client-side."
  },
  {
    q: "Can a zero knowledge password manager recover my master password?",
    a: "No, and that is the point. There is no email reset path, no support tool, and no escrowed key that could reconstruct your vault. If there were, zero knowledge would be a marketing word. Recovery works through fragments instead: an optional Shamir 3-of-5 scheme splits a recovery secret into five fragments, and any three can rebuild access. Lose the key and every fragment, and the vault stays sealed."
  },
  {
    q: "Is zero knowledge encryption really unbreakable?",
    a: "No cryptography is unbreakable in an absolute sense, and honest pages do not claim it. What zero knowledge guarantees is narrower and verifiable: the attack surface is your master secret and your device, not the vendor's servers. Memory-hard Argon2id derivation makes offline guessing expensive, and the code that implements it is public (github.com/VaultKeepR/vaultkeepr-public, MIT license) so the parameters are checkable, not taken on trust."
  },
  {
    q: "How is this different from normal encryption?",
    a: "In a normal encrypted service, the provider holds the keys or a path back to them: an email reset, a support override, a key escrow. The encryption protects against outsiders. In a zero knowledge design, there is no provider-side key at all, so the encryption protects against the provider itself: against breach, subpoena, and internal misuse at once."
  },
  {
    q: "Can I verify the encryption claims myself?",
    a: "Yes. The cryptography core is published under the MIT license at github.com/VaultKeepR/vaultkeepr-public. You can read the sealing code, the Argon2id parameters, the SessionKeyStore design, and the HMAC-SHA256 commitment scheme, then build and run it yourself. That is what 'zero knowledge' should mean: claims you can check, backed by code you can read."
  }
];

export default async function ZeroKnowledgePage() {
  const h = await headers();
  const nonce = h.get("x-nonce") ?? undefined;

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
          { name: "Zero-Knowledge Password Manager", item: "/zero-knowledge" }
        ]}
      />
      <script
        type="application/ld+json"
        nonce={nonce}
        dangerouslySetInnerHTML={{ __html: faqJsonLd }}
      />

      <article className="mx-auto max-w-3xl px-4 sm:px-6 py-12 sm:py-20">
        <h1 className="text-3xl sm:text-5xl font-black tracking-tight">
          Zero-Knowledge Password Manager, Explained
        </h1>
        <p className="mt-6 text-lg text-vk-muted leading-relaxed">
          &ldquo;Zero-knowledge&rdquo; is the most abused phrase in the password manager market, so
          this page makes no appeal to trust. Below is what {APP_NAME} actually does, primitive by
          primitive, with the source you can read. The claim is narrow: <strong>the service that
          stores your vault has no technical ability to read it.</strong> Everything else, what that
          guarantees, what it forbids, and what it cannot save you from, follows from the code.
        </p>

        <div className="prose prose-invert max-w-none text-vk-muted space-y-4 mt-10">
          <h2 className="text-2xl font-bold text-vk-text pt-6">What Zero Knowledge Means, Precisely</h2>
          <p>
            A zero knowledge design answers one question with no:{" "}
            <strong>could the provider read your vault if it wanted to, or was legally compelled
            to?</strong> If encryption keys exist only on your devices, if encryption happens before
            any upload, and if no recovery path can reconstruct those keys, the answer is no. The
            servers hold noise. A subpoena produces noise. A rogue employee gets noise.
          </p>
          <p>
            Most services that call themselves zero knowledge stop at the first condition and
            quietly keep an email reset that undoes the other two. The test is always the recovery
            design, because that is where the property gets traded away.
          </p>

          <h2 className="text-2xl font-bold text-vk-text pt-6">The Proof Is in the Code</h2>
          <p>
            The cryptography core is public under the MIT license:{" "}
            <a className="text-vk-accent hover:underline" href="https://github.com/VaultKeepR/vaultkeepr-public" target="_blank" rel="noopener noreferrer">github.com/VaultKeepR/vaultkeepr-public</a>.
            These are the load-bearing pieces:
          </p>
          <ul className="list-none pl-0 space-y-3">
            <li className="flex gap-2 items-start">
              <Lock className="w-4 h-4 text-vk-accent mt-0.5 shrink-0" />
              <span><strong>Vault encryption:</strong> <strong>XChaCha20-Poly1305</strong>, authenticated encryption with a random 192-bit nonce per operation. Every entry is sealed on your device before storage.</span>
            </li>
            <li className="flex gap-2 items-start">
              <Key className="w-4 h-4 text-vk-accent mt-0.5 shrink-0" />
              <span><strong>Key derivation:</strong> <strong>Argon2id</strong> with time cost 3, memory cost 64 MiB, parallelism 4. Memory-hard derivation is what makes offline brute-force on a stolen vault expensive.</span>
            </li>
            <li className="flex gap-2 items-start">
              <ShieldCheck className="w-4 h-4 text-vk-accent mt-0.5 shrink-0" />
              <span><strong>Session keys:</strong> the <strong>SessionKeyStore</strong> keeps key material in memory for the duration of an unlock, derived again on the next unlock. Keys are not written to disk alongside the vault.</span>
            </li>
            <li className="flex gap-2 items-start">
              <EyeOff className="w-4 h-4 text-vk-accent mt-0.5 shrink-0" />
              <span><strong>Integrity commitments:</strong> <strong>HMAC-SHA256</strong> binds each vault version to its key material, so a tampered or substituted blob fails verification instead of decrypting.</span>
            </li>
          </ul>
          <p>
            Read it, build it, run it. The parameters above are the ones in the repository, not
            aspirations, and any divergence between this page and the code is a bug report.
          </p>

          <h2 className="text-2xl font-bold text-vk-text pt-6">What Zero Knowledge Guarantees</h2>
          <p>
            The server, in every storage mode, only ever sees:
          </p>
          <ul className="list-none pl-0 space-y-2">
            {[
              "Ciphertext: sealed vault blobs it can store and replicate but not open.",
              "A content address: where to find the latest version.",
              "Account signatures: proof you control the account, which reveals nothing about the vault's contents."
            ].map((item) => (
              <li key={item} className="flex gap-2 items-start">
                <CheckCircle2 className="w-4 h-4 text-vk-accent mt-0.5 shrink-0" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
          <p>
            From that follows breach resilience by construction. A compromise of the infrastructure
            yields encrypted blobs that cost an attacker an offline brute-force against Argon2id,
            per vault, with no shortcut through the vendor.
          </p>

          <h2 className="text-2xl font-bold text-vk-text pt-6">What It Forbids, on Purpose</h2>
          <p>
            Zero knowledge has a price, and it is worth stating it plainly:{" "}
            <strong>there is no reset by email.</strong> Not as a policy choice that could be
            reversed, but as a consequence of the architecture. An email reset that hands back vault
            access would require the key, which would require the key to exist server-side, which
            would end the property. Support cannot recover your master secret. Nobody can.
          </p>
          <p>
            Products that offer both &ldquo;zero knowledge&rdquo; and &ldquo;lost password
            recovery&rdquo; are offering one of them in name only. The recovery question is where
            every zero knowledge claim lives or dies.
          </p>

          <h2 className="text-2xl font-bold text-vk-text pt-6">What It Cannot Save You From</h2>
          <p>
            Honest accounting includes the failure mode. <strong>If you lose your master key, you
            lose the vault.</strong> No support ticket, no identity check, no court order recovers
            it, because nothing on the server side can decrypt it. This is the same property read
            from the other direction.
          </p>
          <p>
            That is why recovery is designed around fragments instead of escrow. An optional{" "}
            <strong>Shamir 3-of-5</strong> scheme splits a recovery secret into five independent
            fragments, kept in separate places or with separate people, and any three rebuild
            access. Two fragments are useless, so losing one location does not lock you out or
            leak anything. The scheme keeps recovery humanly possible without ever creating a
            master backdoor.
          </p>
          <ul className="list-none pl-0 space-y-2">
            {[
              "Lose your key with no fragments: the vault stays sealed, permanently.",
              "Lose one or two fragments: three remaining fragments still recover access.",
              "An attacker with two fragments: still locked out, by design."
            ].map((item) => (
              <li key={item} className="flex gap-2 items-start">
                <AlertTriangle className="w-4 h-4 text-vk-accent mt-0.5 shrink-0" />
                <span>{item}</span>
              </li>
            ))}
          </ul>

          <h2 className="text-2xl font-bold text-vk-text pt-6">Where to Go From Here</h2>
          <p>
            The broader landscape, cloud versus self-hosted versus decentralized, is covered in the{" "}
            <Link className="text-vk-accent hover:underline" href="/password-manager">password manager guide</Link>.
            Where the ciphertext lives, including running your own IPFS node, is on the{" "}
            <Link className="text-vk-accent hover:underline" href="/self-hosted">self-hosted page</Link>.
            And since every claim here reduces to &ldquo;read the code&rdquo;, the shortest
            verification path is to{" "}
            <Link className="text-vk-accent hover:underline" href="/download">download VaultKeepR</Link>{" "}
            and keep{" "}
            <a className="text-vk-accent hover:underline" href="https://github.com/VaultKeepR/vaultkeepr-public" target="_blank" rel="noopener noreferrer">vaultkeepr-public</a>{" "}
            open in a tab while you do it.
          </p>

          <h2 className="text-2xl font-bold text-vk-text pt-6">Frequently Asked Questions</h2>
        </div>

                <Faq items={faqItems.map((item) => ({ question: item.q, answer: item.a }))} linkLabel="Direct link to this question" />

        <div className="mt-12 pt-6 border-t border-vk-border text-sm text-vk-muted flex flex-wrap gap-4">
          <Link href="/password-manager" className="text-vk-accent hover:underline">Password manager guide</Link>
          <Link href="/self-hosted" className="text-vk-accent hover:underline">Self-hosted options</Link>
          <Link href="/download" className="text-vk-accent hover:underline">Download</Link>
          <Link href="/security" className="text-vk-accent hover:underline">Security policy</Link>
        </div>
      </article>

      <LandingFooter />
    </main>
  );
}