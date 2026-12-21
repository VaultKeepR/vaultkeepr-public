import type { BlogPostMeta } from "@/lib/blogUtils";
import { APP_NAME } from "@/lib/branding";

const BRAND_SUFFIX = ` | ${APP_NAME}`;

export const BLOG_SEO_TITLES: Record<string, string> = {
  "chiffrement-sans-mot-de-passe-prf":
    "Chiffrement sans mot de passe : la PRF WebAuthn",
  "guide-gestionnaire-passwordless":
    "Gestionnaire passwordless : guide complet",
  "heritage-numerique-web3":
    "Héritage numérique Web3 : sécuriser ses accès",
  "stocker-phrase-de-recuperation-crypto":
    "Stocker sa seed phrase crypto en sécurité",
  "gestionnaire-sans-email-2026":
    "Gestionnaire de mots de passe sans email (2026)",
  "synchronisation-decentralisee-crdt-ipfs":
    "Synchronisation décentralisée : CRDT + IPFS",
  "gestionnaire-sans-email-ni-telephone":
    "Gestionnaire sans email ni téléphone : le guide",
  "pourquoi-vaultkeepr": "Notre vision de la sécurité des mots de passe",
  "alternatives-keeper": "Alternatives à Keeper : comparatif 2026",
  "gestionnaire-auto-heberge-raspberry-pi":
    "Gestionnaire auto-hébergé sur Raspberry Pi",
  "comment-nous-evitons-les-attaques-de-phishing":
    "Vaincre le phishing : protéger ses identifiants",
  "supprimer-comptes-en-ligne-definitivement":
    "Supprimer un compte en ligne définitivement",
  "meilleur-gestionnaire-auto-heberge": "Gestionnaires auto-hébergés comparés (2026)",
  "argon2id-explique": "Argon2id expliqué : dérivation de clé",
  "erreurs-gestionnaire-mots-de-passe":
    "5 erreurs de gestionnaire de mots de passe",
  "shamir-secret-sharing-explique": "Shamir Secret Sharing expliqué",
  "bitwarden-vs-vaultwarden-comparatif":
    "Bitwarden vs Vaultwarden : comparatif 2026",
  "meilleur-gestionnaire-sans-email":
    "Gestionnaire de mots de passe sans email",
  "guide-migration-lastpass": "Migration LastPass : exporter et importer",
  "xchacha20-poly1305-chiffrement":
    "XChaCha20-Poly1305 : le chiffrement expliqué",
  "ipfs-pour-la-securite-des-mots-de-passe":
    "IPFS pour la sécurité des mots de passe",
  "vaultkeepr-face-a-1password": "VaultKeepR face à 1Password : comparatif",
  "chiffrement-zero-knowledge": "Chiffrement zero-knowledge expliqué",
  "sauvegarde-nfc-chiffree": "Sauvegarde NFC chiffrée : clé maîtresse",
  "account-abstraction-passkeys-explique":
    "Account Abstraction et passkeys expliqués",
  "what-is-zero-knowledge-encryption":
    "What Is Zero-Knowledge Encryption?",
  "bitwarden-vs-vaultwarden": "Bitwarden vs Vaultwarden: Which Is Better?",
  "passwordless-password-manager-guide":
    "Passwordless Password Manager: How It Works",
  "vaultkeepr-vs-1password":
    "VaultKeepR vs 1Password: Encryption, Ownership, Cost",
  "password-manager-without-email-or-phone":
    "Password Manager Without Email or Phone (2026)",
  "keeper-alternatives": "Keeper Alternatives: Top Password Managers",
  "digital-inheritance-web3":
    "Digital Inheritance in Web3: Secure Your Legacy",
  "how-we-prevent-phishing-attacks":
    "How VaultKeepR Prevents Phishing Attacks",
  "passwordless-encryption-prf":
    "Passwordless Encryption: WebAuthn PRF Explained",
  "argon2id-key-derivation": "Argon2id: Key Derivation Explained",
  "how-to-delete-online-accounts-permanently":
    "Delete Online Accounts Permanently (2026)",
  "zero-knowledge-architecture": "Zero-Knowledge Architecture Explained",
  "shamir-secret-sharing-password-manager":
    "Shamir Secret Sharing for Password Managers",
  "no-email-password-manager-2026": "No Email Password Manager in 2026",
  "how-to-migrate-from-lastpass":
    "LastPass Migration Guide: Export and Import",
  "shamir-secret-sharing-explained":
    "Shamir Secret Sharing: Recovery Explained",
  "self-hosted-password-manager-raspberry-pi":
    "Self-Hosted Password Manager on Raspberry Pi",
  "decentralized-sync-crdt-ipfs": "Decentralized Sync with CRDT and IPFS",
  "how-to-store-crypto-seed-phrases-safely":
    "How to Store Crypto Seed Phrases Safely (2026)",
  "why-were-building-vaultkeepr": "Why We're Building VaultKeepR",
  "password-audit-checklist": "Password Audit Checklist for Developers",
  "best-self-hosted-password-manager":
    "Best Self-Hosted Password Manager (2026)",
  "encrypted-password-sharing": "Encrypted Password Sharing for Teams",
  "the-case-for-a-password-manager-in-2026-beyond-memorization":
    "The Case for a Password Manager in 2026",
  "best-password-manager-without-email":
    "Best Password Manager Without Email (2026)",
  "account-abstraction-passkeys":
    "Account Abstraction and Passkeys Explained",
  "xchacha20-poly1305-encryption":
    "Why XChaCha20-Poly1305 for Password Encryption",
  "family-password-manager": "Family Password Manager: Secure Shared Access",
  "password-reuse-statistics": "Password Reuse Statistics: The Real Cost",
  "dark-web-password-monitoring": "Dark Web Password Monitoring Explained",
  "no-subscription-password-manager": "No Subscription Password Manager",
  "password-manager-security-risks":
    "Password Manager Security Risks Explained",
  "nfc-encrypted-backup": "NFC Encrypted Backup for Your Master Key",
  "passkeys-vs-passwords": "Passkeys vs Passwords: What Changes",
  "phishing-attack-prevention":
    "Phishing Attack Prevention: Why It Still Works",
  "digital-inheritance-password-manager":
    "Digital Inheritance with a Password Manager",
  "zero-knowledge-password-manager":
    "Zero-Knowledge Password Manager: How It Works",
  "password-manager-mistakes": "5 Password Manager Mistakes to Avoid",
  "master-password-vs-biometric":
    "Master Password vs Biometric Authentication",
  // Hashnode migration (2026-11): SERP-budget titles for the imported posts.
  "bitwarden-alternative": "Best Bitwarden Alternatives in 2026",
  "gestionnaire-mots-de-passe-open-source":
    "Mots de passe open source : le vrai tableau",
  "password-managers-that-don-t-require-an-account-your-2026-guide":
    "Password Managers Without an Account (2026)",
  // SEO/GEO content (commit b805b3f4): SERP-budget titles (<= 52 chars + " | VaultKeepR" = <= 65 chars).
  "access-vault-from-another-device":
    "Access Your Password Vault from Another Device",
  "coffre-fort-numerique-documents-personnels":
    "Coffre-fort numérique pour documents personnels",
  "self-hosted-password-manager-without-running-a-server":
    "Self-Hosted Password Manager Without a Server",
  "vaultkeepr-vs-bitwarden":
    "VaultKeepR vs Bitwarden: Architecture & Privacy",
  // Terminal pages added on 2026-12-14: SERP-budget titles
  // (<= 52 chars + " | VaultKeepR" = <= 65 chars).
  "vaultkeepr-cli-agent-mcp":
    "VaultKeepR CLI, Agent CLI and MCP Server",
  "outils-terminal-agent-mcp-vaultkeepr":
    "CLI, CLI d'agent et serveur MCP VaultKeepR",
  // Posts published from the managed store only (not in this checkout): titles
  // measured on the live site during the 2026-12-13 SEO audit.
  "bip39-seed-phrase-explained":
    "BIP-39 Seed Phrase: Crypto Recovery Guide",
  "cross-device-sync-without-cloud":
    "Cross-Device Sync Without Cloud: P2P Guide",
  "decentralized-password-manager":
    "Decentralized Password Manager: P2P vs Cloud",
  "ipfs-for-password-security":
    "IPFS for Security: Why We Don't Use Cloud",
  "open-source-vs-closed-source-security":
    "Open Source vs Closed Source Security"
};

// A title may already end with the brand, with either separator. Both are
// removed before the canonical suffix is appended, so a title never carries the
// brand twice and every page uses the same separator.
const BRAND_END = new RegExp(`\\s*(?:—|–|\\||-)\\s*${APP_NAME}\\s*$`);

/** Remove a trailing brand suffix, with whatever separator was used. */
export function stripBrandSuffix(title: string): string {
  return title.replace(BRAND_END, "").trim();
}

/**
 * Title used when a post has no SERP override: its own title plus the canonical
 * brand suffix, with any brand the author already wrote removed first.
 */
export function fallbackBlogTitle(title: string): string {
  return `${stripBrandSuffix(title)}${BRAND_SUFFIX}`;
}

export function getBlogSeoTitle(
  post: Pick<BlogPostMeta, "slug" | "lang" | "title">
): string {
  const override = BLOG_SEO_TITLES[post.slug];
  return fallbackBlogTitle(override ?? post.title);
}
