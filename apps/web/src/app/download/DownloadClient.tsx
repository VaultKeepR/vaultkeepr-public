"use client";

import Link from "next/link";
import { LandingHeader } from "@/components/landing/LandingHeader";
import { LandingFooter } from "@/components/landing/LandingFooter";
import { Logo } from "@/components/Logo";
import { useLocale } from "@/context/LocaleContext";
import { getAppOrigin } from "@/lib/siteHost";
import { trackStoreClick } from "@/lib/umami";
import {
  Chrome,
  Smartphone,
  Shield,
  Download,
  Server,
  Terminal,
  ExternalLink } from
"lucide-react";

const CHROME_STORE_URL =
"https://chromewebstore.google.com/detail/cdonfcgaaigbjdbkejekkggoicnbnmjk?utm_source=item-share-cb";
const APP_STORE_URL =
"https://apps.apple.com/fr/app/vaultkeepr-encrypted-vault/id6759988698";
const PLAY_STORE_URL =
"https://play.google.com/store/apps/details?id=xyz.vaultkeepr.app";

interface PlatformCardProps {
  icon: React.ReactNode;
  title: string;
  description: string;
  cta: string;
  href: string;
  highlight?: boolean;
  onClick?: () => void;
  /** False for an in-site route, so the card does not open a new tab. */
  external?: boolean;
}

function PlatformCard({
  icon,
  title,
  description,
  cta,
  href,
  highlight,
  onClick,
  external = true
}: PlatformCardProps) {
  const inner =
  <div
    className="group relative flex flex-col items-center text-center rounded-2xl p-8 sm:p-10 transition-all duration-300"
    style={{
      border: highlight ?
      "1px solid var(--vk-accent)" :
      "1px solid var(--vk-border)",
      background: "var(--vk-bg)",
      boxShadow: highlight ?
      "0 20px 48px rgba(0,0,0,0.35)" :
      "0 12px 32px rgba(0,0,0,0.25)"
    }}>

    {highlight &&
    <span
      className="absolute -top-3 left-1/2 -translate-x-1/2 font-mono text-[10px] px-4 py-1 rounded-full"
      style={{
        background: "var(--vk-bg-subtle)",
        color: "var(--vk-accent)",
        border: "1px solid var(--vk-accent)"
      }}>

      RECOMMENDED
    </span>
    }

    <div
    className="w-16 h-16 rounded-2xl flex items-center justify-center mb-5"
    style={{
      background: highlight ?
      "rgba(212, 77, 77, 0.12)" :
      "rgba(245, 238, 238, 0.05)"
    }}>

      {icon}
    </div>

    <h2
    className="text-xl font-semibold mb-2"
    style={{ color: "var(--vk-text)" }}>

      {title}
    </h2>
    <p
    className="text-sm leading-relaxed mb-6 max-w-xs"
    style={{ color: "var(--vk-text-muted)" }}>

      {description}
    </p>

    <span
    className="mt-auto inline-flex items-center gap-2 rounded-xl px-7 py-3.5 text-sm font-semibold transition-all duration-200 group-hover:opacity-[0.96]"
    style={{
      background: highlight ?
      "var(--vk-accent)" :
      "transparent",
      color: highlight ? "#fff" : "var(--vk-text)",
      border: highlight ?
      "none" :
      "1px solid var(--vk-border)"
    }}>

      {cta}
      <ExternalLink className="w-3.5 h-3.5 opacity-70" strokeWidth={2} />
    </span>
  </div>;

  return (
    <a
      href={href}
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      onClick={onClick}
      className="block no-underline">

      {inner}
    </a>);

}

export default function DownloadClient() {
  const { t, locale } = useLocale();
  const appOrigin = getAppOrigin();

  return (
    <main id="main-content" tabIndex={-1}
      className="min-h-[100dvh] relative antialiased"
      style={{ backgroundColor: "var(--vk-bg)", color: "var(--vk-text)" }}>

      <div className="relative z-10">
        <LandingHeader vaultAppOrigin={appOrigin || undefined} />

        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-14 sm:py-20 pb-6">
          <div className="text-center mb-14">
            <div className="flex justify-center">
              <Logo
              size={64}
              className="rounded-2xl shadow-2xl shadow-black/50 ring-1 ring-white/[0.06]" />

            </div>
            <div className="flex items-center justify-center gap-2.5 mt-6 mb-3">
              <Download
              className="w-7 h-7 shrink-0"
              strokeWidth={1.75}
              style={{ color: "var(--vk-accent)" }} />

              <h1
              className="text-3xl sm:text-4xl font-bold tracking-tight"
              style={{ color: "var(--vk-text)" }}>

                {t("downloadPage.title")}
              </h1>
            </div>
            <p
            className="text-base sm:text-lg max-w-xl mx-auto leading-relaxed"
            style={{ color: "var(--vk-text-muted)" }}>

              {t("downloadPage.subtitle")}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 sm:gap-8 mb-10">
            {}
            <PlatformCard
              icon={<Chrome className="w-8 h-8" strokeWidth={1.5} style={{ color: "var(--vk-accent)" }} />}
              title={t("downloadPage.extensionTitle")}
              description={t("downloadPage.extensionDesc")}
              cta={t("downloadPage.extensionCta")}
              href={CHROME_STORE_URL}
              onClick={() => trackStoreClick("chrome")}
              highlight />

            {}
            <PlatformCard
              icon={<Smartphone className="w-8 h-8" strokeWidth={1.5} style={{ color: "var(--vk-accent)" }} />}
              title={t("downloadPage.iosTitle")}
              description={t("downloadPage.iosDesc")}
              cta={t("downloadPage.iosCta")}
              href={APP_STORE_URL}
              onClick={() => trackStoreClick("ios")} />

            {}
            <PlatformCard
              icon={<Smartphone className="w-8 h-8" strokeWidth={1.5} style={{ color: "var(--vk-accent)" }} />}
              title="Android"
              description={locale === "fr" ?
              "Téléchargez l'application Android sur le Google Play Store pour profiter du déverrouillage biométrique et du remplissage automatique natif." :
              "Download the Android app from the Google Play Store for native biometric unlock and autofill."}
              cta={locale === "fr" ? "Disponible sur Google Play" : "Get it on Google Play"}
              href={PLAY_STORE_URL}
              onClick={() => trackStoreClick("android")} />

            <PlatformCard
              icon={<Terminal className="w-8 h-8" strokeWidth={1.5} style={{ color: "var(--vk-accent)" }} />}
              title={locale === "fr" ? "CLI d'agent" : "Agent CLI"}
              description={locale === "fr" ?
              "vaultkeepr est la CLI terminal de votre coffre. vaultkeepr-agent lance des commandes pour un agent, avec seulement les entrées autorisées par un mandat, et aucune commande n'affiche de valeur." :
              "vaultkeepr is the terminal CLI for your own vault. vaultkeepr-agent runs commands for an agent, with only the entries a mandate allows, and no command prints a value."}
              cta={locale === "fr" ? "Lire la doc CLI" : "Read the CLI docs"}
              href={locale === "fr" ? "https://docs.vaultkeepr.xyz/fr/docs/cli-agent" : "https://docs.vaultkeepr.xyz/docs/agent-cli"} />

            <PlatformCard
              icon={<Server className="w-8 h-8" strokeWidth={1.5} style={{ color: "var(--vk-accent)" }} />}
              title={locale === "fr" ? "Node IPFS auto-hébergé" : "Self-hosted IPFS node"}
              description={locale === "fr" ?
              "Un node que vous exécutez pour synchroniser votre coffre. Il ne stocke que des données chiffrées, et l'auto-hébergement est gratuit." :
              "A node you run to sync your vault. It stores only encrypted data, and self-hosting is free."}
              cta={locale === "fr" ? "Voir le guide d'auto-hébergement" : "See the self-hosting guide"}
              href={locale === "fr" ? "/fr/auto-heberge" : "/self-hosted"}
              external={false} />

          </div>

          <Link
            href={locale === "fr" ? "/fr/migrate/1password" : "/migrate/1password"}
            className="block no-underline rounded-2xl p-5 sm:p-6 mb-10 text-center transition-colors hover:border-vk-accent"
            style={{ border: "1px solid var(--vk-border)", background: "var(--vk-bg-subtle)" }}>
            <span className="text-sm sm:text-base font-semibold" style={{ color: "var(--vk-text)" }}>
              {locale === "fr"
                ? "Vous utilisez déjà un gestionnaire ? Migrez en 3 étapes"
                : "Already using a password manager? Migrate in 3 steps"}
            </span>
            <span className="block mt-1 text-xs" style={{ color: "var(--vk-text-muted)" }}>
              {locale === "fr"
                ? "1Password, Bitwarden, Vaultwarden, LastPass, Keeper, trousseau Apple"
                : "1Password, Bitwarden, Vaultwarden, LastPass, Keeper, Apple Keychain"}
            </span>
          </Link>

          {}
          <div className="rounded-2xl p-6 sm:p-8 text-center mb-16" style={{ border: "1px solid var(--vk-border)", background: "var(--vk-bg)", boxShadow: "0 12px 32px rgba(0,0,0,0.25)" }}>
            <Shield
            className="w-10 h-10 mx-auto mb-4"
            strokeWidth={1.5}
            style={{ color: "var(--vk-accent)" }} />

            <h3
            className="text-lg font-semibold mb-2"
            style={{ color: "var(--vk-text)" }}>

              {t("downloadPage.privacyTitle")}
            </h3>
            <p
            className="text-sm leading-relaxed max-w-lg mx-auto"
            style={{ color: "var(--vk-text-muted)" }}>

              {t("downloadPage.privacyDesc")}
            </p>
          </div>

          {}
          <div className="rounded-2xl p-6 sm:p-10 mb-10" style={{ border: "1px solid var(--vk-border)", background: "var(--vk-bg)", boxShadow: "0 12px 32px rgba(0,0,0,0.25)" }}>
            <h2
            className="text-xl font-semibold mb-6"
            style={{ color: "var(--vk-text)" }}>

              {locale === "fr" ? "Pourquoi télécharger VaultKeepR ?" : "Why download VaultKeepR?"}
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-x-8 gap-y-8">
              <div>
                <h3 className="text-sm font-semibold mb-2" style={{ color: "var(--vk-text)" }}>
                  {locale === "fr" ? "Chiffrement zero-knowledge de bout en bout" : "End-to-end zero-knowledge encryption"}
                </h3>
                <p className="text-sm leading-relaxed" style={{ color: "var(--vk-text-muted)" }}>
                  {locale === "fr" ?
                  "Chaque mot de passe, carte bancaire et identité est chiffré sur votre appareil avec XChaCha20-Poly1305 avant toute synchronisation. Les serveurs ne stockent que du texte chiffré que ni nous ni personne ne peut déchiffrer. Il n'existe nulle part de copie en clair de vos secrets." :
                  "Every password, bank card and identity is encrypted on your device with XChaCha20-Poly1305 before it ever syncs. Our servers only store ciphertext that nobody, including us, can decrypt. No plaintext copy of your secrets exists anywhere."}
                </p>
              </div>
              <div>
                <h3 className="text-sm font-semibold mb-2" style={{ color: "var(--vk-text)" }}>
                  {locale === "fr" ? "Aucun compte, aucun e-mail requis" : "No account, no email required"}
                </h3>
                <p className="text-sm leading-relaxed" style={{ color: "var(--vk-text-muted)" }}>
                  {locale === "fr" ?
                  "L'inscription ne demande ni e-mail ni compte : les clés sont générées sur votre appareil, par une passkey sur le web et l'extension et par votre biométrie dans les applications mobiles, et l'adresse de compte est dérivée localement. Aucune donnée personnelle n'est collectée au passage." :
                  "Sign-up needs no email and no account: keys are generated on your device, with a passkey in the web app and the extension and with your biometrics in the mobile apps, and the account address is derived locally. No personal data is collected along the way."}
                </p>
              </div>
              <div>
                <h3 className="text-sm font-semibold mb-2" style={{ color: "var(--vk-text)" }}>
                  {locale === "fr" ? "Synchronisation décentralisée IPFS" : "Decentralized IPFS sync"}
                </h3>
                <p className="text-sm leading-relaxed" style={{ color: "var(--vk-text-muted)" }}>
                  {locale === "fr" ?
                  "Vos coffres se réconcilient entre Chrome, iOS et Android via le réseau IPFS et un CRDT : modifications en attente localement lors d'une coupure réseau, resynchro automatique dès la reconnexion." :
                  "Vaults reconcile across Chrome, iOS and Android through the IPFS network and a CRDT: edits made during a network outage queue up locally, then sync automatically once you reconnect."}
                </p>
              </div>
              <div>
                <h3 className="text-sm font-semibold mb-2" style={{ color: "var(--vk-text)" }}>
                  {locale === "fr" ? "Mode hors ligne complet" : "Fully offline capable"}
                </h3>
                <p className="text-sm leading-relaxed" style={{ color: "var(--vk-text-muted)" }}>
                  {locale === "fr" ?
                  "Un cache local conserve l'accès à vos identifiants même sans connexion Internet. Consultez, copiez et remplissez vos mots de passe dans l'avion ou sur un réseau public non fiable." :
                  "A local cache keeps your credentials accessible even without internet. Browse, copy and fill passwords on a plane or over an untrusted public network without losing access."}
                </p>
              </div>
              <div>
                <h3 className="text-sm font-semibold mb-2" style={{ color: "var(--vk-text)" }}>
                  {locale === "fr" ? "Protection anti-phishing intégrée" : "Built-in phishing protection"}
                </h3>
                <p className="text-sm leading-relaxed" style={{ color: "var(--vk-text-muted)" }}>
                  {locale === "fr" ?
                  "L'extension compare chaque domaine à une liste compacte de sites malveillants connus avant tout remplissage automatique. La vérification s'effectue localement, sans envoyer vos habitudes de navigation à personne." :
                  "Before autofilling anything, the extension checks each domain against a bundled blocklist of known malicious sites. The check runs locally and never sends your browsing habits anywhere."}
                </p>
              </div>
              <div>
                <h3 className="text-sm font-semibold mb-2" style={{ color: "var(--vk-text)" }}>
                  {locale === "fr" ? "Open source et auditable" : "Open source and auditable"}
                </h3>
                <p className="text-sm leading-relaxed" style={{ color: "var(--vk-text-muted)" }}>
                  {locale === "fr" ?
                  "Les bibliothèques de chiffrement du coffre sont publiées publiquement : indépendamment des affirmations marketing, la cryptographie annoncée peut être vérifiée ligne par ligne par la communauté." :
                  "The vault cryptography libraries are published openly: instead of trusting our marketing claims, anyone can verify the advertised crypto line by line."}
                </p>
              </div>
            </div>
          </div>

          {}
          <div className="rounded-2xl p-6 sm:p-8 mb-10" style={{ border: "1px solid var(--vk-border)", background: "var(--vk-bg)", boxShadow: "0 12px 32px rgba(0,0,0,0.25)" }}>
            <h2
            className="text-lg font-semibold mb-4"
            style={{ color: "var(--vk-text)" }}>

              {locale === "fr" ? "Démarrer en deux minutes" : "Get started in two minutes"}
            </h2>
            <ol className="list-decimal pl-6 space-y-3 max-w-2xl mx-auto">
              {locale === "fr" ?
            <>
                  <li className="text-sm leading-relaxed" style={{ color: "var(--vk-text-muted)" }}>
                    Installez l'extension depuis le Chrome Web Store, puis épinglez-la dans votre barre d'outils.
                  </li>
                  <li className="text-sm leading-relaxed" style={{ color: "var(--vk-text-muted)" }}>
                    Créez votre coffre sans aucun compte ni e-mail : l'enregistrement par passkey (Face ID, Touch ID ou clé de sécurité) génère vos clés localement.
                  </li>
                  <li className="text-sm leading-relaxed" style={{ color: "var(--vk-text-muted)" }}>
                    Importez vos mots de passe existants, les guides pas à pas sont disponibles sur la page{" "}
                    <Link href="/fr/migrate" className="underline hover:opacity-90">migration</Link>
                    .
                  </li>
                  <li className="text-sm leading-relaxed" style={{ color: "var(--vk-text-muted)" }}>
                    Sur mobile, installez l'app iOS ou Android : le coffre se crée ou se restaure sur l'appareil (mot de passe maître, sauvegarde importée ou appairage par QR depuis un autre appareil), la biométrie le déverrouille, et la synchronisation chiffrée passe par IPFS entre vos appareils.
                  </li>
                </>
             :
            <>
                  <li className="text-sm leading-relaxed" style={{ color: "var(--vk-text-muted)" }}>
                    Install the extension from the Chrome Web Store, then pin it to your toolbar.
                  </li>
                  <li className="text-sm leading-relaxed" style={{ color: "var(--vk-text-muted)" }}>
                    Create your vault without any account or email: passkey enrollment (Face ID, Touch ID or a security key) generates your keys locally.
                  </li>
                  <li className="text-sm leading-relaxed" style={{ color: "var(--vk-text-muted)" }}>
                    Import your existing passwords, step-by-step instructions live on the{" "}
                    <Link href="/migrate" className="underline hover:opacity-90">migration guides</Link>
                    {" "}page.
                  </li>
                  <li className="text-sm leading-relaxed" style={{ color: "var(--vk-text-muted)" }}>
                    On mobile, install the iOS or Android app: the vault is created or restored on the device (master password, an imported backup, or a QR pairing from another device), then biometrics unlock it and encrypted sync over IPFS keeps every device up to date.
                  </li>
                </>
            }
            </ol>
          </div>

          {}
          <div className="rounded-2xl p-6 sm:p-8 mb-16" style={{ border: "1px solid var(--vk-border)", background: "var(--vk-bg)", boxShadow: "0 12px 32px rgba(0,0,0,0.25)" }}>
            <h2
            className="text-lg font-semibold mb-4"
            style={{ color: "var(--vk-text)" }}>

              {locale === "fr" ? "Questions fréquentes" : "Frequently asked questions"}
            </h2>
            <div className="space-y-5 max-w-2xl mx-auto">
              <div>
                <h3 className="text-sm font-semibold" style={{ color: "var(--vk-text)" }}>
                  {locale === "fr" ? "Faut-il créer un compte pour utiliser VaultKeepR ?" : "Do I need an account to use VaultKeepR?"}
                </h3>
                <p className="text-sm leading-relaxed mt-1" style={{ color: "var(--vk-text-muted)" }}>
                  {locale === "fr" ?
                  "Non. Aucun e-mail, aucun numéro de téléphone : votre identité repose sur une clé générée sur votre appareil (passkey sur le web et l'extension, biométrie de l'appareil sur mobile) et une adresse de compte dérivée côté client." :
                  "No email and no phone number are required: your identity rests on a key generated on your device (a passkey in the web app and the extension, device biometrics in the mobile apps) and a client-side derived account address."}
                </p>
              </div>
              <div>
                <h3 className="text-sm font-semibold" style={{ color: "var(--vk-text)" }}>
                  {locale === "fr" ? "Quelles plateformes sont prises en charge ?" : "Which platforms are supported?"}
                </h3>
                <p className="text-sm leading-relaxed mt-1" style={{ color: "var(--vk-text-muted)" }}>
                  {locale === "fr" ?
                  "L'extension fonctionne dans Chrome, Edge, Brave et tout navigateur à base de Chromium. Les applications natives couvrent iOS et Android, avec la même philosophie zero-knowledge." :
                  "The extension runs on Chrome, Edge, Brave and every Chromium-based browser. Native apps cover iOS and Android with the same zero-knowledge philosophy."}
                </p>
              </div>
              <div>
                <h3 className="text-sm font-semibold" style={{ color: "var(--vk-text)" }}>
                  {locale === "fr" ? "Comment fonctionne la synchronisation ?" : "How does sync work?"}
                </h3>
                <p className="text-sm leading-relaxed mt-1" style={{ color: "var(--vk-text-muted)" }}>
                  {locale === "fr" ?
                  "Vos coffres sont scellés avec XChaCha20-Poly1305 avant de quitter l'appareil, adressés par CID sur le réseau IPFS et réconciliés avec un CRDT. Le serveur ne voit jamais de texte clair." :
                  "Vaults are sealed with XChaCha20-Poly1305 before leaving the device, addressed by CID on the IPFS network and reconciled with a CRDT. Servers only ever see ciphertext."}
                </p>
              </div>
              <div>
                <h3 className="text-sm font-semibold" style={{ color: "var(--vk-text)" }}>
                  {locale === "fr" ? "Et si je perds mon téléphone ?" : "What if I lose my phone?"}
                </h3>
                <p className="text-sm leading-relaxed mt-1" style={{ color: "var(--vk-text-muted)" }}>
                  {locale === "fr" ?
                  "La récupération fragmentée est optionnelle : elle découpe un secret de secours en parts indépendantes, à configurer avant toute perte, avec un mot de passe de secours, et à conserver hors de l'appareil. Sans elle, un coffre créé en biométrie ne survit pas à la perte du téléphone ; un coffre à mot de passe maître se rouvre avec ce mot de passe." :
                  "Fragmented recovery is optional: it splits a backup secret into independent parts, set up before any loss, with a backup password, and kept off the device. Without it, a vault created with biometrics does not survive a lost phone; a vault with a master password reopens with that password."}
                </p>
              </div>
              <p className="text-sm pt-1" style={{ color: "var(--vk-text-muted)" }}>
                {locale === "fr" ? "Pour l'architecture complète :" : "For the full architecture:"}{" "}
                <a href={locale === "fr" ? "https://docs.vaultkeepr.xyz/fr/docs" : "https://docs.vaultkeepr.xyz/docs"} className="underline hover:opacity-90">{locale === "fr" ? "documentation technique" : "technical docs"}</a>{" · "}
                <Link href={locale === "fr" ? "/fr/auto-heberge" : "/self-hosted"} className="underline hover:opacity-90">{locale === "fr" ? "votre propre node IPFS" : "run your own IPFS node"}</Link>{" · "}
                <Link href={locale === "fr" ? "/fr/compare" : "/compare"} className="underline hover:opacity-90">{locale === "fr" ? "comparatifs" : "comparisons"}</Link>{" · "}
                <Link href="/blog" className="underline hover:opacity-90">{locale === "fr" ? "articles techniques" : "technical blog"}</Link>
              </p>
            </div>
          </div>
        </div>

        <LandingFooter />
      </div>
    </main>);

}