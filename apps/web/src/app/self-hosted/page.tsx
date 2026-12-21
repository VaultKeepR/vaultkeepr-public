import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { APP_NAME } from "@/lib/branding";
import { BreadcrumbScript } from "@/lib/schema";
import { Database, Server, FileDown, CheckCircle2, XCircle } from "lucide-react";

import { LandingHeader } from "@/components/landing/LandingHeader";
import { LandingFooter } from "@/components/landing/LandingFooter";
import { Faq } from "@/components/landing/Faq";
import { NodeInstallBlock } from "@/components/selfhost/NodeInstallBlock";

// Cible SEO : self hosted password manager — 880/mois, KD 8 (DataForSEO 11/11/2026)

export const metadata: Metadata = {
  title: `Self-Hosted Password Manager: Run Your Own Node | ${APP_NAME}`,
  description:
    "Self hosted password manager choices compared: managed sync, your own IPFS node, or encrypted .vkvault export. No server to operate.",
  alternates: {
    canonical: "/self-hosted",
    languages: {
      "x-default": "/self-hosted",
      en: "/self-hosted",
      fr: "/fr/auto-heberge"
    }
  },
  openGraph: { images: [{ url: "/opengraph-image" }],
    type: "website",
    alternateLocale: ["fr_FR"],
    locale: "en_US",
    title: `Self-Hosted Password Manager: Run Your Own Node | ${APP_NAME}`,
    description:
      "Self hosted password manager choices compared: managed sync, your own IPFS node, or encrypted .vkvault export. No server to operate.",
    url: "/self-hosted"
  },
  twitter: {
    card: "summary_large_image",
    title: `Self-Hosted Password Manager: Run Your Own Node | ${APP_NAME}`,
    description:
      "Self hosted password manager choices compared: managed sync, your own IPFS node, or encrypted .vkvault export. No server to operate."
  }
};

const faqItems = [
  {
    q: "Which self hosted password manager is most secure?",
    a: "The most secure option is the one whose encryption does not depend on where it is hosted. VaultKeepR encrypts your vault client-side with XChaCha20-Poly1305 and derives keys with Argon2id (time cost 3, memory cost 64 MiB, parallelism 4), so self hosting changes who stores the ciphertext, not who can read it. Hosted or self hosted, the storage layer only ever sees encrypted blobs."
  },
  {
    q: "How do I find where all my passwords are stored?",
    a: "Check three places: your browser sync settings (Chrome, Edge and Safari each keep a password store tied to a browser account), any standalone manager you have used, and your operating system keychain. Export each to CSV, import them into your new vault, then delete the CSV files. VaultKeepR imports from all major managers and browsers."
  },
  {
    q: "Can I run a standalone password manager without any server?",
    a: "VaultKeepR works in three modes. Managed sync stores your encrypted vault in the cloud and the service cannot read it. A personal node runs on your own machine and serves your vault over IPFS. And an encrypted .vkvault export moves your vault entirely by hand, with no infrastructure at all. Only the second and third modes are fully standalone."
  },
  {
    q: "What is the difference with Vaultwarden?",
    a: "Vaultwarden reimplements the Bitwarden server so you can self host it, but you still operate a server: a Docker container, TLS certificates, backups, and patching. VaultKeepR has no equivalent server to operate. Sync happens through managed encrypted storage or through your own IPFS node, and the vault file itself is portable."
  },
  {
    q: "Do I lose my passwords if my node goes offline?",
    a: "No. Every device keeps a local encrypted copy of the vault, so reading and autofilling credentials keeps working without connectivity. When your node comes back, changes sync again. You can also publish the vault to your node and resolve it from another device through a public IPFS gateway as a fallback."
  },
  {
    q: "Is the self hosted option free?",
    a: "The node software is open source (github.com/VaultKeepR/vaultkeepr-node) and free to run on your own hardware. Export and import of .vkvault files are free too. Paid plans only concern the managed sync service, and the encryption is identical in every mode."
  }
];

export default async function SelfHostedPage() {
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
          { name: "Self-Hosted Password Manager", item: "/self-hosted" }
        ]}
      />
      <script
        type="application/ld+json"
        nonce={nonce}
        dangerouslySetInnerHTML={{ __html: faqJsonLd }}
      />

      <article className="mx-auto max-w-3xl px-4 sm:px-6 py-12 sm:py-20">
        <h1 className="text-3xl sm:text-5xl font-black tracking-tight">
          Self-Hosted Password Manager: Run Your Own Node
        </h1>
        <p className="mt-6 text-lg text-vk-muted leading-relaxed">
          Self hosting a password manager used to mean one thing: running a sync server at home and
          inheriting its whole job list. {APP_NAME} approaches the problem differently. The vault is
          encrypted on your device, so the only question self hosting answers is where the
          ciphertext lives. This page walks through the three modes, what each one costs you in
          operations, and how they compare to the Vaultwarden route.
        </p>

        <div className="prose prose-invert max-w-none text-vk-muted space-y-4 mt-10">
          <h2 className="text-2xl font-bold text-vk-text pt-6">What Self Hosting Actually Means Here</h2>
          <p>
            The encryption happens before anything is stored. Your master secret goes through{" "}
            <strong>Argon2id</strong> (time cost 3, memory cost 64 MiB, parallelism 4) on your device,
            and the vault is sealed with <strong>XChaCha20-Poly1305</strong>. No mode, hosted or
            self hosted, gives any storage layer the ability to read your entries. Self hosting only
            changes who holds the encrypted blob and who keeps it available.
          </p>
          <p>
            That reframing matters because the traditional self hosting pitch trades your data
            privacy for a new operational burden. Here the privacy does not depend on the trade.
            You pick the mode based on convenience and uptime preferences, not on trust.
          </p>

          <h2 className="text-2xl font-bold text-vk-text pt-6">Mode 1: Managed Sync, Encrypted Storage</h2>
          <p>
            The default mode keeps a managed encrypted copy of your vault in the cloud and a managed
            pointer at <code>/api/vault-cid</code> that tells your devices where to find the latest
            version. Be precise about what that means: the service exists, and it cannot read the
            vault. It stores ciphertext and a content address, nothing else.
          </p>
          <p>
            Zero configuration, cross-device sync out of the box, and the same encryption as every
            other mode. The trade is availability: if the managed storage is unreachable, devices
            fall back to their local encrypted copy until it returns.
          </p>
          <ul className="list-none pl-0 space-y-2">
            {[
              "No setup: sync works on first launch.",
              "Vault storage and pointer are managed, encryption keys are not.",
              "Every device keeps a local encrypted copy for offline reading."
            ].map((item) => (
              <li key={item} className="flex gap-2 items-start">
                <CheckCircle2 className="w-4 h-4 text-vk-accent mt-0.5 shrink-0" />
                <span>{item}</span>
              </li>
            ))}
          </ul>

          <h2 className="text-2xl font-bold text-vk-text pt-6">Mode 2: Your Own Node</h2>
          <div className="not-prose py-2">
            <NodeInstallBlock lang="en" />
          </div>
          <p>
            For full ownership you run{" "}
            <a className="text-vk-accent hover:underline" href="https://github.com/VaultKeepR/vaultkeepr-node" target="_blank" rel="noopener noreferrer">vaultkeepr-node</a>{" "}
            (v0.1.0), an open source IPFS node published on GitHub releases with sha512 checksums
            for each build. You self host both the storage and the pointer: the node pins your
            encrypted vault and announces its IPNS name.
          </p>
          <p>
            Configuration is a single <code>vaultkeepr-node.json</code> file:
          </p>
          <ul className="list-disc pl-6 space-y-2">
            <li><code>rpcUrl</code>: the RPC endpoint the node exposes. Bind it to your LAN and sync from any device at home.</li>
            <li><code>token</code>: the RPC token. It is mandatory, the node refuses unauthenticated RPC calls.</li>
            <li><code>gatewayUrl</code>: a public IPFS gateway used as fallback when direct peers are unreachable.</li>
          </ul>
          <p>
            Cross-device sync works peer to peer: publish the vault from one device to your node,
            resolve it from another by IPNS name, and use the public gateway as a fallback path.
            You handle the operational basics of a long running process, but there is no database
            server, no TLS certificate, and no multi user surface to patch: the node speaks IPFS
            and stores encrypted blobs.
          </p>

          <h2 className="text-2xl font-bold text-vk-text pt-6">Mode 3: Encrypted Export, No Infrastructure</h2>
          <p>
            The most standalone option skips infrastructure entirely. Export your vault to a{" "}
            <code>.vkvault</code> file, an encrypted archive sealed with the same XChaCha20-Poly1305
            parameters, and move it yourself: USB key, your own cloud drive, a disk backup. Import
            it on any device with your master secret and the vault is intact.
          </p>
          <p>
            This is also your exit path. The format is documented, so no mode holds your data
            hostage, and exports double as offline backups you control end to end.
          </p>

          <div className="grid sm:grid-cols-3 gap-4 not-prose py-2">
            <div className="p-4 rounded-xl border border-vk-border bg-vk-bg-subtle">
              <Database className="w-5 h-5 text-vk-accent mb-2" />
              <h3 className="font-bold text-vk-text text-sm mb-1">Managed sync</h3>
              <p className="text-xs text-vk-muted leading-relaxed">
                Cloud encrypted storage plus a managed pointer. Nothing to operate, nothing to
                back up. The service cannot read the vault.
              </p>
            </div>
            <div className="p-4 rounded-xl border border-vk-border bg-vk-bg-subtle">
              <Server className="w-5 h-5 text-vk-accent mb-2" />
              <h3 className="font-bold text-vk-text text-sm mb-1">Your own node</h3>
              <p className="text-xs text-vk-muted leading-relaxed">
                vaultkeepr-node pins the ciphertext and announces it over IPNS. LAN sync, RPC
                token required, public gateway fallback.
              </p>
            </div>
            <div className="p-4 rounded-xl border border-vk-border bg-vk-bg-subtle">
              <FileDown className="w-5 h-5 text-vk-accent mb-2" />
              <h3 className="font-bold text-vk-text text-sm mb-1">Encrypted export</h3>
              <p className="text-xs text-vk-muted leading-relaxed">
                A .vkvault file moved by hand. No infrastructure, no accounts, just an encrypted
                archive and your master secret.
              </p>
            </div>
          </div>

          <h2 className="text-2xl font-bold text-vk-text pt-6">The Vaultwarden Comparison, Honestly</h2>
          <p>
            Vaultwarden is a competent lightweight reimplementation of the Bitwarden server, and
            running it is a real option. But look at the job description. You commit to a Docker
            container, a database on persistent storage, TLS certificates in front of it, backups
            of that database, and version upgrades when they ship. It is a server in the full
            sense, because the Bitwarden architecture needs one.
          </p>
          <ul className="list-none pl-0 space-y-3">
            <li className="flex gap-2 items-start">
              <XCircle className="w-4 h-4 text-vk-accent mt-0.5 shrink-0" />
              <span><strong>Vaultwarden:</strong> the sync server is the product. Uptime, backups and patching are yours.</span>
            </li>
            <li className="flex gap-2 items-start">
              <CheckCircle2 className="w-4 h-4 text-vk-accent mt-0.5 shrink-0" />
              <span><strong>{APP_NAME}:</strong> the vault is an encrypted file. Managed sync needs no setup, the node is a single binary with a token, and the export needs nothing at all.</span>
            </li>
          </ul>

          <h2 className="text-2xl font-bold text-vk-text pt-6">Which Mode Should You Pick</h2>
          <p>
            Start with managed sync: it is the default because it fits most people and the service
            cannot read the vault. Move to your own node when you want the ciphertext on hardware
            you control, or when you want sync that keeps working without any vendor. Keep{" "}
            <code>.vkvault</code> exports as a backup habit regardless of mode, because a file you
            can restore anywhere is the cheapest insurance there is.
          </p>
          <p>
            Step by step instructions for the node live in the{" "}
            <a className="text-vk-accent hover:underline" href="https://docs.vaultkeepr.xyz/guides/self-hosting" target="_blank" rel="noopener noreferrer">self hosting guide</a>{" "}
            on the documentation site, and the code is at{" "}
            <a className="text-vk-accent hover:underline" href="https://github.com/VaultKeepR/vaultkeepr-node" target="_blank" rel="noopener noreferrer">github.com/VaultKeepR/vaultkeepr-node</a>.
            You can{" "}
            <Link className="text-vk-accent hover:underline" href="/download">download VaultKeepR</Link> and try
            any mode without committing, or read the{" "}
            <Link className="text-vk-accent hover:underline" href="/compare">comparisons page</Link> first.
          </p>

          <h2 className="text-2xl font-bold text-vk-text pt-6">Frequently Asked Questions</h2>
        </div>

                <Faq items={faqItems.map((item) => ({ question: item.q, answer: item.a }))} linkLabel="Direct link to this question" />

        <div className="mt-12 pt-6 border-t border-vk-border text-sm text-vk-muted flex flex-wrap gap-4">
          <Link href="/password-manager" className="text-vk-accent hover:underline">Password manager guide</Link>
          <Link href="/zero-knowledge" className="text-vk-accent hover:underline">Zero-knowledge explained</Link>
          <a href="https://docs.vaultkeepr.xyz/guides/self-hosting" className="text-vk-accent hover:underline">Self hosting guide</a>
          <Link href="/compare" className="text-vk-accent hover:underline">Comparisons</Link>
          <Link href="/pricing" className="text-vk-accent hover:underline">Pricing</Link>
        </div>
      </article>

      <LandingFooter />
    </main>
  );
}