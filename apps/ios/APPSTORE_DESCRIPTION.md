# Apple App Store Connect — Metadata

> Copy-paste these fields into App Store Connect.

---

## App Name (30 chars max)
```
VaultKeepR
```

## Subtitle (30 chars max)
```
Self-hosted vault, no account
```

## Keywords (100 chars max, comma-separated)
```
offline,autofill,passkeys,totp,2fa,passphrase,encrypted,zero knowledge,sync,backup,cards,notes,seed
```

## Promotional Text (170 chars max)
```
End-to-end encrypted password vault with built-in 2FA, autofill, and cross-device sync. No cloud account needed.
```

## What's New — English (4000 chars max)
```
Version 1.8.0

• Light Theme — A beautiful new light mode is now available! Toggle between light and dark in Settings, or let it follow your system automatically
• Email Breach Monitoring — Add your email addresses to receive instant alerts when your credentials appear in known data leaks
• Privacy Section — Reorganized Settings with a dedicated Privacy section: sync frequency, clipboard auto-clear, Terms of Service analysis, and session persistence grouped together
• Security Hardening — 41 security improvements including certificate pinning fixes, native crypto corrections, and enhanced autofill protection
• Bug Fixes — Fixed AutoFill crashes, improved Cloud navigation, resolved theme rendering issues, and polished the overall experience
```

## What's New — French
```
Version 1.8.0

• Mode clair — Un nouveau thème clair est disponible ! Basculez entre le mode clair et sombre dans les Paramètres, ou laissez-le suivre automatiquement votre système
• Surveillance des fuites de données — Ajoutez vos adresses email pour recevoir des alertes instantanées lorsque vos identifiants apparaissent dans des fuites connues
• Section Confidentialité — Paramètres réorganisés avec une section Confidentialité dédiée : fréquence de sync, effacement du presse-papiers, analyse des CGU et persistance de session regroupés
• Renforcement de la sécurité — 41 améliorations de sécurité incluant le pinning de certificats, des correctifs cryptographiques natifs et une protection AutoFill renforcée
• Corrections — Correction des crashs AutoFill, amélioration de la navigation Cloud, résolution des problèmes de rendu du thème et amélioration générale de l'expérience
```

---

# ENGLISH

## Description — English (4000 chars max)
```
VaultKeepR — Your passwords, your rules.

A privacy-first password vault that encrypts everything on your device before it ever leaves. No account needed. No server storing your secrets. Just you and your encrypted vault.

LIGHT & DARK MODES
Choose between light and dark themes — or let VaultKeepR follow your system automatically. Every screen adapts beautifully to your preference.

KEEP EVERYTHING IN ONE PLACE
Store passwords, usernames, TOTP codes, secure notes, and payment cards — organized with smart tags, favorites, and instant search.

BUILT-IN TWO-FACTOR AUTHENTICATION (2FA)
No need for a separate authenticator app. VaultKeepR generates your TOTP codes right next to your passwords. One tap to copy, zero hassle.

AUTOFILL THAT JUST WORKS
Automatically fill credentials in Safari and any app via iOS AutoFill — instant, secure logins everywhere.

FACE ID AND TOUCH ID
Unlock your vault with biometrics. Your master password stays protected in the Secure Enclave.

ZERO-KNOWLEDGE SECURITY
Your master password never leaves your device. Everything is encrypted locally (XChaCha20-Poly1305 + Argon2id). Even we can't read your data — by design.

SYNC WITHOUT THE CLOUD
Share your encrypted vault between devices via decentralized IPFS storage. No cloud account required. Your data travels encrypted and stays under your control.

Run your own IPFS node and sync peer-to-peer — your vault, your hardware.

CROSS-PLATFORM
Available on iOS, Chrome, and Android. Your vault follows you everywhere, always encrypted, always private.

POWERFUL TOOLS
- Password generator with strength meter
- Breach scanner via HaveIBeenPwned (k-anonymity)
- Email breach monitoring — get notified when your emails appear in data leaks
- AI-powered Terms of Service analysis
- Encrypted file sharing with PIN protection
- Secure document storage
- NFC identity scanning

BUILT FOR PRIVACY
- End-to-end encrypted — unreadable without your master password
- Open architecture — export your data anytime
- No tracking, no analytics, no ads

DATA COLLECTION & PRIVACY DISCLOSURE
Your vault is encrypted on-device and never readable by VaultKeepR or any third party. For sync and security features, the app makes these optional network contacts (no personal data, no tracking):
- Sync: encrypted vault stored via decentralized IPFS. Background checks run on a configurable schedule (default 5 min; can be Off/Manual).
- Shared documents: sends a wallet identifier and IP address to the operator as a lookup key.
- Breach scanner: uses k-anonymity — only a password hash prefix is sent, never the password.
- Account abstraction (optional): sponsored blockchain transactions may route through a VaultKeepR proxy.

All optional, only when you use the feature. Passwords, TOTP secrets, and vault contents are never transmitted in readable form. See https://vaultkeepr.xyz/privacy

TECHNICAL DETAILS
- Encryption: XChaCha20-Poly1305 (AEAD)
- Key derivation: Argon2id (memory-hard KDF)
- Sync: IPFS-based encrypted replication
- Authentication: WebAuthn/FIDO2 passkey support
- Biometrics: Face ID / Touch ID with Secure Enclave

VaultKeepR is free. Premium features available with an optional subscription.

Decentralized. Private. Yours.
```

---

# FRANCAIS

## Sous-titre — Français (30 chars max)
```
Gestionnaire de mots de passe
```

## Mots-clés — Français (100 caractères max, séparés par des virgules)
```
coffre,chiffré,chiffrement,autofill,passkeys,totp,2fa,carte,identité,notes,offline,sécurisé
```

## Texte promotionnel — Français (170 chars max)
```
Coffre-fort de mots de passe chiffré de bout en bout avec 2FA intégré, remplissage auto et synchronisation entre appareils.
```

## Description — Français (4000 chars max)
```
VaultKeepR — Vos mots de passe, vos règles.

Un coffre-fort de mots de passe qui chiffre tout sur votre appareil avant que quoi que ce soit n'en sorte. Pas de compte à créer. Pas de serveur qui stocke vos secrets. Juste vous et votre coffre-fort chiffré.

MODES CLAIR ET SOMBRE
Choisissez entre les thèmes clair et sombre — ou laissez VaultKeepR suivre automatiquement votre système. Chaque écran s'adapte à votre préférence.

TOUT AU MÊME ENDROIT
Stockez mots de passe, identifiants, codes TOTP, notes sécurisées et cartes bancaires — organisés avec tags intelligents, favoris et recherche instantanée.

2FA INTÉGRÉE
Plus besoin d'une app d'authentification séparée. VaultKeepR génère vos codes TOTP à côté de vos mots de passe. Un tap pour copier.

REMPLISSAGE AUTOMATIQUE
Remplissez vos identifiants dans Safari et toutes vos apps via le remplissage automatique iOS — des connexions instantanées et sécurisées.

FACE ID ET TOUCH ID
Déverrouillez votre coffre-fort avec la biométrie. Votre mot de passe maître reste protégé dans le Secure Enclave.

SÉCURITÉ ZERO-KNOWLEDGE
Votre mot de passe maître ne quitte jamais votre appareil. Tout est chiffré localement (XChaCha20-Poly1305 + Argon2id). Même nous ne pouvons pas lire vos données — c'est par conception.

SYNCHRONISATION SANS LE CLOUD
Partagez votre coffre-fort chiffré entre vos appareils via un stockage décentralisé IPFS. Pas de compte cloud. Vos données voyagent chiffrées et restent sous votre contrôle.

Hébergez votre propre nœud IPFS et synchronisez en pair-à-pair — votre coffre, votre machine.

MULTI-PLATEFORME
Disponible sur iOS, Chrome et Android. Votre coffre-fort vous suit partout, toujours chiffré, toujours privé.

OUTILS PUISSANTS
- Générateur de mots de passe avec indicateur de force
- Scanner de fuites via HaveIBeenPwned (k-anonymat)
- Surveillance des fuites email — soyez notifié quand vos emails apparaissent dans des fuites
- Analyse IA des conditions d'utilisation
- Partage de fichiers chiffré avec PIN
- Stockage sécurisé de documents
- Lecture d'identité par NFC

CONÇU POUR LA VIE PRIVÉE
- Chiffrement de bout en bout — illisible sans votre mot de passe maître
- Architecture ouverte — exportez vos données à tout moment
- Zéro tracking, zéro analytics, zéro pub

DÉCLARATION — CONFIDENTIALITÉ
Votre coffre est chiffré sur votre appareil et ne peut être lu ni par VaultKeepR ni par un tiers. Pour la sync et les fonctions de sécurité, l'app effectue ces contacts réseau optionnels (aucune donnée personnelle, aucun tracking) :
- Sync : coffre chiffré stocké via IPFS décentralisé. Vérifications en arrière-plan sur un calendrier configurable (par défaut 5 min ; peut être Désactivé/Manuel).
- Documents partagés : envoie un identifiant de wallet et votre IP à l'opérateur comme clé de recherche.
- Scanner de fuites : utilise le k-anonymat — seul un préfixe du hash est envoyé, jamais le mot de passe.
- Abstraction de compte (optionnel) : les transactions blockchain sponsorisées peuvent passer par un proxy VaultKeepR.

Tout est optionnel, uniquement quand vous utilisez la fonction. Mots de passe, secrets TOTP et contenu du coffre ne sont jamais transmis en clair. Voir https://vaultkeepr.xyz/privacy

DÉTAILS TECHNIQUES
- Chiffrement : XChaCha20-Poly1305 (AEAD)
- Dérivation de clé : Argon2id (KDF memory-hard)
- Sync : réplication chiffrée via IPFS
- Authentification : WebAuthn/FIDO2 (passkeys)
- Biométrie : Face ID / Touch ID avec Secure Enclave

VaultKeepR est gratuit. Les fonctionnalités Premium sont disponibles avec un abonnement optionnel.

Décentralisé. Privé. Le vôtre.
```

---

## Privacy Policy URL
```
https://vaultkeepr.xyz/privacy
```

## Support URL
```
https://vaultkeepr.xyz
```

## Screenshot Sizes Required
- 6.7" iPhone (1290 x 2796) — Required
- 6.5" iPhone (1284 x 2778) — Required
- 5.5" iPhone (1242 x 2208) — Optional
- iPad Pro 12.9" (2048 x 2732) — If iPad supported
