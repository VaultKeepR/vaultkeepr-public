export type Currency = "EUR" | "USD";
export type BillingCycle = "month" | "year";
export type PlanSlug = "free" | "premium" | "pro" | "ultimate" | "lifetime";

export interface PlanPricing {
  month: number;
  year: number;
}

export interface PlanQuotas {
  cloudStorage: string;
  secureDocuments: string;
  maxFileSize: string;
}

export interface PlanDefinition {
  slug: PlanSlug;
  label: string;
  labelFr: string;
  tagline: string;
  taglineFr: string;

  prices: Record<Currency, PlanPricing>;

  quotas: PlanQuotas;
  quotasFr: PlanQuotas;

  accent?: boolean;
  badge?: string;
  badgeFr?: string;

  oneTime?: boolean;

  cryptoOnly?: boolean;
}

export const PLANS: PlanDefinition[] = [
{
  slug: "free",
  label: "Free",
  labelFr: "Free",
  tagline: "Full security, always free",
  taglineFr: "Sécurité complète, toujours gratuite",
  prices: { EUR: { month: 0, year: 0 }, USD: { month: 0, year: 0 } },
  quotas: { cloudStorage: "10 MB", secureDocuments: "1 document", maxFileSize: "5 MB" },
  quotasFr: { cloudStorage: "10 Mo", secureDocuments: "1 document", maxFileSize: "5 Mo" }
},
{
  slug: "premium",
  label: "Premium",
  labelFr: "Premium",
  tagline: "For individuals who want convenience",
  taglineFr: "Pour les particuliers qui veulent plus de commodité",
  prices: { EUR: { month: 2.49, year: 17.99 }, USD: { month: 2.99, year: 19.99 } },
  quotas: { cloudStorage: "1 GB", secureDocuments: "2 documents", maxFileSize: "25 MB" },
  quotasFr: { cloudStorage: "1 Go", secureDocuments: "2 documents", maxFileSize: "25 Mo" },
  accent: true,
  badge: "Most Popular",
  badgeFr: "Le plus populaire"
},
{
  slug: "pro",
  label: "Cloud Pro",
  labelFr: "Cloud Pro",
  tagline: "For power users and freelancers",
  taglineFr: "Pour les utilisateurs avancés et freelances",
  prices: { EUR: { month: 3.99, year: 39.99 }, USD: { month: 4.49, year: 44.99 } },
  quotas: { cloudStorage: "50 GB", secureDocuments: "5 documents", maxFileSize: "25 MB" },
  quotasFr: { cloudStorage: "50 Go", secureDocuments: "5 documents", maxFileSize: "25 Mo" }
},
{
  slug: "ultimate",
  label: "Ultimate",
  labelFr: "Ultimate",
  tagline: "For families and teams",
  taglineFr: "Pour les familles et équipes",
  prices: { EUR: { month: 6.99, year: 69.99 }, USD: { month: 7.99, year: 79.99 } },
  quotas: { cloudStorage: "Unlimited*", secureDocuments: "Unlimited", maxFileSize: "50 MB" },
  quotasFr: { cloudStorage: "Illimité*", secureDocuments: "Illimité", maxFileSize: "50 Mo" }
},
{
  slug: "lifetime",
  label: "Lifetime",
  labelFr: "Lifetime",
  tagline: "One-time payment, crypto only",
  taglineFr: "Paiement unique, crypto uniquement",
  prices: { EUR: { month: 299, year: 299 }, USD: { month: 299, year: 299 } },
  quotas: { cloudStorage: "Unlimited*", secureDocuments: "Unlimited", maxFileSize: "50 MB" },
  quotasFr: { cloudStorage: "Illimité*", secureDocuments: "Illimité", maxFileSize: "50 Mo" },
  oneTime: true,
  cryptoOnly: true,
  badge: "Anonymous",
  badgeFr: "Anonyme"
}];


export function formatPrice(plan: PlanDefinition, currency: Currency, billing: BillingCycle): string {
  if (plan.slug === "free") return currency === "EUR" ? "0 €" : "$0";
  const symbol = currency === "EUR" ? "€" : "$";
  const value = plan.prices[currency][billing];
  if (plan.oneTime) return `${symbol}${value}`;
  const formatted = value % 1 === 0 ? value.toString() : value.toFixed(2);
  return `${symbol}${formatted}`;
}

export function formatPricePeriod(plan: PlanDefinition, currency: Currency, billing: BillingCycle): string {
  if (plan.slug === "free") return "forever";
  if (plan.oneTime) return "one-time";
  return billing === "year" ? "/ year" : "/ month";
}

export const formatPricePeriodFr = (plan: PlanDefinition, billing: BillingCycle): string => {
  if (plan.slug === "free") return "pour toujours";
  if (plan.oneTime) return "paiement unique";
  return billing === "year" ? "/ an" : "/ mois";
};



export const FREE_FEATURES = [
"Unlimited passwords, cards & identities",
"XChaCha20-Poly1305 encryption (zero-knowledge)",
"Argon2id key derivation",
"IPFS decentralized sync",
"Chrome, iOS, Android apps",
"Passkey login in the web app and the extension, device biometrics on mobile",
"Offline mode (local cache)",
"Breach scanner (HaveIBeenPwned integration)",
"Quick share (encrypted link, 24h expiry)",
"TOS AI analysis & anti-phishing",
"Export (JSON, encrypted)",
"No email, no account, no tracking"];


export const FREE_FEATURES_FR = [
"Mots de passe, cartes et identités illimités",
"Chiffrement XChaCha20-Poly1305 (zero-knowledge)",
"Dérivation de clé Argon2id",
"Synchronisation décentralisée IPFS",
"Applications Chrome, iOS, Android",
"Connexion par passkey sur le web et l'extension, biométrie de l'appareil sur mobile",
"Mode hors ligne (cache local)",
"Scanner de fuites (intégration HaveIBeenPwned)",
"Partage rapide (lien chiffré, expiration 24h)",
"Analyse IA des CGU & anti-phishing",
"Export (JSON, chiffré)",
"Pas d'email, pas de compte, pas de pistage"];




export const PREMIUM_FEATURES = [
"Everything in Free",
"Encrypted cloud backup",
"TOTP authenticator with encrypted secret storage",
"Email aliases (SimpleLogin / AnonAddy integration)",
"Shamir Secret Sharing recovery (3-of-5 split)",
"Early access to new features",
"Priority email support (< 24 h response)"];


export const PREMIUM_FEATURES_FR = [
"Tout ce qui est inclus dans Free",
"Sauvegarde cloud chiffrée",
"Authentificateur TOTP avec stockage chiffré des secrets",
"Aliases email (intégration SimpleLogin / AnonAddy)",
"Récupération par Shamir Secret Sharing (morcellement 3-sur-5)",
"Accès anticipé aux nouvelles fonctionnalités",
"Support email prioritaire (réponse < 24h)"];




export interface CompareRow {
  label: string;
  labelFr: string;
  free: boolean;
  premium: boolean;
  pro: boolean;
  ultimate: boolean;
  lifetime: boolean;
}

export const COMPARE_ROWS: CompareRow[] = [
{ label: "Unlimited passwords, cards, identities", labelFr: "Mots de passe, cartes, identités illimités", free: true, premium: true, pro: true, ultimate: true, lifetime: true },
{ label: "XChaCha20-Poly1305 encryption", labelFr: "Chiffrement XChaCha20-Poly1305", free: true, premium: true, pro: true, ultimate: true, lifetime: true },
{ label: "Argon2id key derivation", labelFr: "Dérivation de clé Argon2id", free: true, premium: true, pro: true, ultimate: true, lifetime: true },
{ label: "Passkey login (web, extension) and device biometrics (mobile)", labelFr: "Connexion par passkey (web, extension) et biométrie (mobile)", free: true, premium: true, pro: true, ultimate: true, lifetime: true },
{ label: "Chrome / iOS / Android apps", labelFr: "Applications Chrome / iOS / Android", free: true, premium: true, pro: true, ultimate: true, lifetime: true },
{ label: "IPFS decentralized sync", labelFr: "Synchronisation décentralisée IPFS", free: true, premium: true, pro: true, ultimate: true, lifetime: true },
{ label: "Offline mode (local cache)", labelFr: "Mode hors ligne (cache local)", free: true, premium: true, pro: true, ultimate: true, lifetime: true },
{ label: "Breach scanner (HIBP integration)", labelFr: "Scanner de fuites (intégration HIBP)", free: true, premium: true, pro: true, ultimate: true, lifetime: true },
{ label: "Quick Share (encrypted, 24h)", labelFr: "Quick Share (chiffré, 24h)", free: true, premium: true, pro: true, ultimate: true, lifetime: true },
{ label: "TOS AI analysis & anti-phishing", labelFr: "Analyse IA des CGU & anti-phishing", free: true, premium: true, pro: true, ultimate: true, lifetime: true },
{ label: "Export (JSON, encrypted)", labelFr: "Export (JSON, chiffré)", free: true, premium: true, pro: true, ultimate: true, lifetime: true },
{ label: "No email, no account, no tracking", labelFr: "Pas d'email, pas de compte, pas de pistage", free: true, premium: true, pro: true, ultimate: true, lifetime: true },
{ label: "Encrypted cloud backup", labelFr: "Sauvegarde cloud chiffrée", free: false, premium: true, pro: true, ultimate: true, lifetime: true },
{ label: "TOTP authenticator (encrypted secrets)", labelFr: "Authentificateur TOTP (secrets chiffrés)", free: false, premium: true, pro: true, ultimate: true, lifetime: true },
{ label: "Email aliases (SimpleLogin / AnonAddy)", labelFr: "Aliases email (SimpleLogin / AnonAddy)", free: false, premium: true, pro: true, ultimate: true, lifetime: true },
{ label: "Shamir Secret Sharing recovery (3-of-5)", labelFr: "Récupération Shamir Secret Sharing (3-sur-5)", free: false, premium: true, pro: true, ultimate: true, lifetime: true },
{ label: "Early access to new features", labelFr: "Accès anticipé aux nouvelles fonctionnalités", free: false, premium: true, pro: true, ultimate: true, lifetime: true },
{ label: "Priority email support (< 24h)", labelFr: "Support email prioritaire (< 24h)", free: false, premium: true, pro: true, ultimate: true, lifetime: true }];




export interface QuotaRow {
  label: string;
  labelFr: string;
  free: string;
  freeFr: string;
  premium: string;
  premiumFr: string;
  pro: string;
  proFr: string;
  ultimate: string;
  ultimateFr: string;
  lifetime: string;
  lifetimeFr: string;
}

export const QUOTA_ROWS: QuotaRow[] = [
{
  label: "Encrypted cloud storage",
  labelFr: "Stockage cloud chiffré",
  free: "10 MB", freeFr: "10 Mo",
  premium: "1 GB", premiumFr: "1 Go",
  pro: "50 GB", proFr: "50 Go",
  ultimate: "Unlimited*", ultimateFr: "Illimité*",
  lifetime: "Unlimited*", lifetimeFr: "Illimité*"
},
{
  label: "Secure documents",
  labelFr: "Documents sécurisés",
  free: "1 document", freeFr: "1 document",
  premium: "2 documents", premiumFr: "2 documents",
  pro: "5 documents", proFr: "5 documents",
  ultimate: "Unlimited", ultimateFr: "Illimité",
  lifetime: "Unlimited", lifetimeFr: "Illimité"
},
{
  label: "Max file size",
  labelFr: "Taille max par fichier",
  free: "5 MB", freeFr: "5 Mo",
  premium: "25 MB", premiumFr: "25 Mo",
  pro: "25 MB", proFr: "25 Mo",
  ultimate: "50 MB", ultimateFr: "50 Mo",
  lifetime: "50 MB", lifetimeFr: "50 Mo"
}];




export const FAQ_EN = [
{
  q: "Is VaultKeepR really free?",
  a: "Yes. The Free plan is fully featured, has no ads, no telemetry, and no limits on the number of items you store. You can use it forever without paying a cent. We sustain development through Premium subscriptions and the open-source community."
},
{
  q: "What payment methods do you accept?",
  a: "Premium, Cloud Pro and Ultimate plans accept credit cards (Stripe), Apple Pay and Google Pay. The Lifetime plan is available exclusively via anonymous cryptocurrency payment (BTC, ETH, XMR). No email or identity required."
},
{
  q: "Can I cancel my Premium subscription anytime?",
  a: "Yes. You can cancel from your account settings at any time. Your Premium features remain active until the end of the billing period. After that, your account automatically reverts to the Free plan, and you keep all your data."
},
{
  q: "What happens to my data if I downgrade?",
  a: "Nothing is lost. All your passwords, cards, and identities remain in your vault. You simply lose access to Premium features (encrypted cloud backup, TOTP, Shamir recovery, etc.). Your locally-stored data is unaffected."
},
{
  q: "Is there a family or team plan?",
  a: "For larger teams or enterprise deployments (10+ users, SSO, audit logs), contact us at enterprise@vaultkeepr.xyz for custom pricing."
},
{
  q: "Is there a student or non-profit discount?",
  a: "Yes: 50% off all Premium plans for verified students (with .edu email or student ID) and registered non-profit organizations. Email us at support@vaultkeepr.xyz with verification."
},
{
  q: "Why a Premium plan if the Free plan has no limits?",
  a: "Premium funds ongoing development, security audits, and the IPFS infrastructure that powers decentralized sync. The Free plan is not crippled. It has the same encryption and core features. Premium adds convenience (cloud backup, TOTP, recovery) and supports the project."
}];


export const FAQ_FR = [
{
  q: "VaultKeepR est-il vraiment gratuit ?",
  a: "Oui. Le plan Free est complet, sans publicité, sans télémétrie, et sans limite sur le nombre d'éléments que vous stockez. Vous pouvez l'utiliser indéfiniment sans payer un centime. Nous finançons le développement via les abonnements Premium et la communauté open source."
},
{
  q: "Quels moyens de paiement acceptez-vous ?",
  a: "Les plans Premium, Cloud Pro et Ultimate acceptent les cartes de crédit (Stripe), Apple Pay et Google Pay. Le plan Lifetime est disponible exclusivement via paiement crypto anonyme (BTC, ETH, XMR), sans aucun email ou identité requis."
},
{
  q: "Puis-je annuler mon abonnement Premium à tout moment ?",
  a: "Oui. Vous pouvez annuler depuis les paramètres de votre compte à tout moment. Vos fonctionnalités Premium restent actives jusqu'à la fin de la période de facturation. Ensuite, votre compte repasse automatiquement au plan Free, et vous conservez toutes vos données."
},
{
  q: "Que devient mon data si je rétrograde ?",
  a: "Rien n'est perdu. Tous vos mots de passe, cartes et identités restent dans votre coffre. Vous perdez simplement l'accès aux fonctionnalités Premium (sauvegarde cloud chiffrée, TOTP, récupération Shamir, etc.). Vos données stockées localement ne sont pas affectées."
},
{
  q: "Y a-t-il un plan équipe ?",
  a: "Pour les équipes plus importantes ou les déploiements entreprise (10+ utilisateurs, SSO, logs d'audit), contactez-nous à enterprise@vaultkeepr.xyz pour un devis personnalisé."
},
{
  q: "Y a-t-il une réduction étudiant ou association ?",
  a: "Oui : 50 % de réduction sur tous les plans Premium pour les étudiants vérifiés (avec email .edu ou carte étudiante) et les associations enregistrées. Écrivez-nous à support@vaultkeepr.xyz avec votre justificatif."
},
{
  q: "Pourquoi un plan Premium si le plan Free n'a pas de limites ?",
  a: "Premium finance le développement continu, les audits de sécurité, et l'infrastructure IPFS qui alimente la synchronisation décentralisée. Le plan Free n'est pas bridé. Il propose le même chiffrement et les mêmes fonctionnalités de base. Premium ajoute des commodités (sauvegarde cloud, TOTP, récupération) et soutient le projet."
}];