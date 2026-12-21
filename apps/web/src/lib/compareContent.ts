import type { CompetitorData } from "@/data/pSeoData";
import { APP_NAME } from "@/lib/branding";

export type ComparisonLocale = "en" | "fr";

export interface ComparisonFaq {
  question: string;
  answer: string;
}

export const VAULTKEEPR_COMPARE_COPY = {
  en: {
    encryption: "VaultKeepR encrypts vault contents with XChaCha20-Poly1305 and uses Argon2id for password-based key derivation. Argon2id raises the cost of offline guessing, but protection still depends on the unlocking secret, KDF parameters, and device security.",
    access: "VaultKeepR does not require an email-based vault account. Unlock methods depend on the app and compatible hardware. Removing email registration does not prevent phishing, compromised-device access, or metadata linkage.",
    recovery: "If you lose the unlocking secrets without a usable recovery setup or another accessible vault copy, you can lose access to the vault. An email reset cannot recreate a lost encryption key. Test recovery and keep independent backups before relying on them.",
    pricing: "The local vault and IPFS sync are free. Shamir 3-of-5 fragmented recovery is part of Premium. Set it up before losing access; recovery requires the necessary fragments and recovery information.",
    offline: "You can read a local vault without an internet connection once it is available on that device and you can unlock it. Syncing or downloading a remote copy requires network access. A new device needs a vault copy and a supported unlocking method.",
    passkeys: "VaultKeepR supports WebAuthn passkey unlocking through PRF on compatible browsers and authenticators. Biometric unlocking and autofill depend on the app, device, and OS support. Check your setup before relying on a passkey as your only way back into the vault.",
    storage: "VaultKeepR keeps an encrypted local vault and syncs an encrypted vault blob through IPFS. Shamir recovery fragments are separate from that blob. Remote access depends on gateways, continued pinning, and the configured storage services, including S3 backup. Keep a local copy or export that you can unlock.",
    exportCaution: "An unencrypted export exposes your secrets. Use a trusted device, verify the transferred entries, and delete the unencrypted export after verification."
  },
  fr: {
    encryption: "VaultKeepR chiffre le contenu du coffre en XChaCha20-Poly1305 et utilise Argon2id pour la dérivation des clés avec mot de passe. Argon2id augmente le coût des essais hors ligne, mais la protection dépend encore du secret de déverrouillage, des paramètres de la KDF et de la sécurité de l'appareil.",
    access: "VaultKeepR n'exige pas de compte de coffre lié à un e-mail. Les méthodes de déverrouillage dépendent de l'application et du matériel compatible. Retirer l'inscription par e-mail n'empêche pas le phishing, l'accès depuis un appareil compromis ni la corrélation des métadonnées.",
    recovery: "La perte des secrets de déverrouillage sans récupération utilisable ni autre copie accessible peut faire perdre l'accès au coffre. Une réinitialisation par e-mail ne recrée pas une clé de chiffrement perdue. Testez la récupération et conservez des sauvegardes indépendantes avant de vous y fier.",
    pricing: "Le coffre local et la synchronisation IPFS sont gratuits. La récupération fragmentée Shamir 3-sur-5 fait partie de Premium. Configurez-la avant de perdre l'accès ; la récupération nécessite les fragments et les informations de récupération prévus.",
    offline: "Vous pouvez consulter un coffre local sans connexion internet si sa copie est déjà présente sur cet appareil et que vous pouvez la déverrouiller. La synchronisation ou le téléchargement d'une copie distante nécessite le réseau. Un nouvel appareil a besoin d'une copie du coffre et d'une méthode de déverrouillage compatible.",
    passkeys: "VaultKeepR permet le déverrouillage par passkey WebAuthn via PRF sur les navigateurs et authentificateurs compatibles. Le déverrouillage biométrique et le remplissage automatique dépendent de l'application, de l'appareil et du système. Vérifiez votre configuration avant de compter uniquement sur une passkey pour retrouver l'accès au coffre.",
    storage: "VaultKeepR conserve un coffre local chiffré et synchronise un bloc de coffre chiffré via IPFS. Les fragments de récupération Shamir sont distincts de ce bloc. L'accès distant dépend des passerelles, du maintien de l'épinglage (pinning) et des services de stockage configurés, dont la sauvegarde S3. Gardez une copie locale ou un export que vous pouvez déverrouiller.",
    exportCaution: "Un export non chiffré expose vos secrets. Utilisez un appareil de confiance, vérifiez les données transférées et supprimez l'export non chiffré après vérification."
  }
} as const;

/** Only password tools belong in the substitution hubs and sitemap cluster. */
export function isPasswordComparison(comp: Pick<CompetitorData, "comparisonKind">): boolean {
  return comp.comparisonKind === "password-manager" || comp.comparisonKind === "password-generator";
}

/** One FAQ list feeds the visible answers and the route's JSON-LD. */
export function getComparisonFaqs(comp: CompetitorData, locale: ComparisonLocale): ComparisonFaq[] {
  const copy = VAULTKEEPR_COMPARE_COPY[locale];
  const steps = locale === "fr" ? comp.migrationStepsFr : comp.migrationSteps;
  const migration = steps.join(" ");
  const substitute = isPasswordComparison(comp);
  const firstQuestion = locale === "fr"
    ? (substitute ? `Comment transférer mes mots de passe depuis ${comp.name} ?` : `${comp.name} remplace-t-il un gestionnaire de mots de passe ?`)
    : (substitute ? `How can I transfer my passwords from ${comp.name}?` : `Can ${comp.name} replace a password manager?`);
  const firstAnswer = substitute
    ? `${migration} ${copy.exportCaution}`
    : `${comp.comparison[locale].security} ${migration}`;

  if (locale === "fr") {
    return [
      { question: firstQuestion, answer: firstAnswer },
      { question: "Puis-je accéder à mes données hors-ligne ?", answer: copy.offline },
      { question: `${APP_NAME} est-il vraiment gratuit ?`, answer: copy.pricing },
      { question: `${APP_NAME} fonctionne-t-il avec les passkeys et la biométrie ?`, answer: copy.passkeys },
      { question: "Où sont réellement stockées mes données ?", answer: copy.storage }
    ];
  }

  return [
    { question: firstQuestion, answer: firstAnswer },
    { question: "Can I access my passwords offline?", answer: copy.offline },
    { question: `Is ${APP_NAME} really free?`, answer: copy.pricing },
    { question: `Does ${APP_NAME} work with passkeys and biometrics?`, answer: copy.passkeys },
    { question: "Where is my data actually stored?", answer: copy.storage }
  ];
}
