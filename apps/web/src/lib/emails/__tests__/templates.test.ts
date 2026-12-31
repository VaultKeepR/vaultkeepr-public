import { describe, expect, it } from "vitest";
import { buildInviteEmailHtml, getInviteSubject } from "../../legacyEmails";
import {
  buildLegacyNotifyEmailHtml,
  getLegacyNotifySubject,
  type LegacyEmailType,
} from "../legacyNotify";
import { buildLicenseEmailHtml, formatLicenseDate, getLicenseEmailSubject } from "../premiumLicense";
import { buildVaultDeleteOtpEmailHtml, getVaultDeleteSubject } from "../vaultDelete";
import { buildContactEmailHtml, getContactEmailSubject } from "../contact";
import {
  buildMagicLinkEmailHtml,
  buildMagicLinkText,
  getMagicLinkSubject,
  type MagicLinkKind,
} from "../enterpriseMagic";
import {
  localeFromAcceptLanguage,
  normalizeEmailLocale,
  parseEmailLocale,
  resolveEmailLocale,
  type EmailLocale,
} from "../theme";

const TEMPLATE_HTML = [
  buildInviteEmailHtml("https://vaultkeepr.xyz/legacy/invite#demo", "fr"),
  buildInviteEmailHtml("https://vaultkeepr.xyz/legacy/invite#demo", "en"),
  buildLicenseEmailHtml({
    locale: "fr",
    licenseKey: "VK-DEMO-1234-ABCD",
    premiumUntil: "2027-03-31",
    tier: "cloud_pro",
  }),
  buildLicenseEmailHtml({
    locale: "en",
    licenseKey: "VK-DEMO-1234-ABCD",
    premiumUntil: "2027-03-31",
    tier: "cloud_pro",
  }),
  buildVaultDeleteOtpEmailHtml({
    locale: "fr",
    code: "482913",
    accountAddress: "0x1a2B3c4D5e6F7890AbCdEf1234567890aBcDeF12",
  }),
  buildVaultDeleteOtpEmailHtml({
    locale: "en",
    code: "482913",
    accountAddress: "0x1a2B3c4D5e6F7890AbCdEf1234567890aBcDeF12",
  }),
  buildContactEmailHtml({
    locale: "fr",
    name: "Camille Martin",
    email: "camille@example.test",
    message: "Bonjour",
  }),
  buildContactEmailHtml({
    locale: "en",
    name: "Camille Martin",
    email: "camille@example.test",
    message: "Hello",
  }),
  ...(["console", "admin"] as MagicLinkKind[]).flatMap((kind) =>
    (["fr", "en"] as EmailLocale[]).map((locale) =>
      buildMagicLinkEmailHtml({
        kind,
        locale,
        link: "https://vaultkeepr.xyz/console/verify?token=demo",
        year: 2026,
      })
    )
  ),
];

describe("branded email theme", () => {
  it("renders every template on the public vaultkeepr.xyz theme with email-safe fallbacks", () => {
    for (const html of TEMPLATE_HTML) {
      expect(html).toContain("<!DOCTYPE html>");
      expect(html).toContain("https://vaultkeepr.xyz/logos/vaultkeepr-shield-og.png");
      expect(html).toContain("'DM Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif");
      expect(html).toContain("#080505");
      expect(html).toContain("#131010");
      expect(html).toContain("#e55757");
      expect(html).toContain("#c94545");
      expect(html).toContain('name="viewport"');
      expect(html).toContain('name="color-scheme" content="light dark"');
      expect(html).toContain('name="supported-color-schemes" content="light dark"');
      expect(html).toContain("@media screen and (max-width: 620px)");
      expect(html).toContain("@media (prefers-color-scheme: dark)");
      expect(html).toContain("[data-ogsc]");
      expect(html).toContain("[data-ogsb]");
      expect(html).toContain('role="presentation"');
      expect(html).toContain("vaultkeepr.xyz");
      expect(html).not.toContain("app.vaultkeepr.xyz");
      expect(html).not.toContain("icon-512.png");
      expect(html).not.toContain("undefined");
      expect(html).not.toMatch(/Wallet|portefeuille/i);
    }
  });

  it("draws rounded card and panel outlines with nested 1px frames instead of CSS borders", () => {
    const invite = buildInviteEmailHtml("https://vaultkeepr.xyz/legacy/invite#demo", "fr");
    const license = buildLicenseEmailHtml({
      locale: "fr",
      licenseKey: "VK-DEMO-1234-ABCD",
      premiumUntil: "2027-03-31",
    });
    const otp = buildVaultDeleteOtpEmailHtml({
      locale: "en",
      code: "482913",
      accountAddress: "0x1a2B3c4D5e6F7890AbCdEf1234567890aBcDeF12",
    });
    expect(invite).toContain('class="vk-card-frame"');
    expect(invite).toContain('class="vk-card-panel"');
    expect(invite).toContain('class="vk-panel-frame"');
    expect(invite).toContain("background-color:#131010;border-radius:17px;");
    expect(invite).toContain("padding:1px;background-color:#2b2020;border-radius:18px;");
    expect(license).toContain("vk-panel-accent-frame");
    expect(otp).toContain("vk-warning-frame");
    for (const html of [invite, license, otp]) {
      expect(html).not.toMatch(/class="vk-(?:card|panel)[^"]*"[^>]*style="[^"]*border:/);
    }
  });

  it("keeps the logo alt text and compact mobile styles", () => {
    const html = buildInviteEmailHtml("https://vaultkeepr.xyz/legacy/invite#demo", "fr");
    expect(html).toContain('alt="VaultKeepR"');
    expect(html).toContain("width:100% !important");
    expect(html).toContain("box-sizing:border-box !important");
    expect(html).toContain("font-size:24px !important");
  });

  it("resolves locales from explicit values and Accept-Language quality", () => {
    expect(parseEmailLocale("fr")).toBe("fr");
    expect(parseEmailLocale("fr-CA")).toBe("fr");
    expect(parseEmailLocale("EN-us")).toBe("en");
    expect(parseEmailLocale("de")).toBeUndefined();
    expect(normalizeEmailLocale("de", "fr")).toBe("fr");
    expect(localeFromAcceptLanguage("fr-FR,fr;q=0.9,en-US;q=0.8")).toBe("fr");
    expect(localeFromAcceptLanguage("de-DE,en-US;q=0.8,fr;q=0.9")).toBe("fr");
    expect(localeFromAcceptLanguage("en-GB,en;q=0.9", "fr")).toBe("en");
    expect(localeFromAcceptLanguage(null, "en")).toBe("en");
    expect(resolveEmailLocale("en", "fr-FR", "fr")).toBe("en");
    expect(resolveEmailLocale("de", "fr-FR", "en")).toBe("fr");
    expect(resolveEmailLocale(undefined, undefined, "fr")).toBe("fr");
  });
});

describe("legacy emails", () => {
  it("renders invite in both languages on the public origin with escaped links", () => {
    for (const locale of ["fr", "en"] as const) {
      const html = buildInviteEmailHtml("https://vaultkeepr.xyz/legacy/invite#a&b", locale);
      expect(html).toContain(`<html lang="${locale}"`);
      expect(html).toContain("https://vaultkeepr.xyz/legacy/invite#a&amp;b");
      expect(html).toContain(locale === "fr" ? "En savoir plus" : "Learn more");
    }
    expect(buildInviteEmailHtml("https://vaultkeepr.xyz/legacy/invite#demo", "fr")).toContain(
      "Vous avez été désigné(e) comme bénéficiaire"
    );
    expect(buildInviteEmailHtml("https://vaultkeepr.xyz/legacy/invite#demo", "en")).toContain(
      "You have been designated as a beneficiary"
    );
    expect(getInviteSubject("fr")).toContain("Vous êtes bénéficiaire");
    expect(getInviteSubject("en")).toContain("digital legacy beneficiary");
  });

  it("renders all five notification types in both languages", () => {
    const types: LegacyEmailType[] = [
      "heartbeat_warning",
      "heartbeat_critical",
      "legacy_activated",
      "legacy_revoked",
      "claim_ready",
    ];
    for (const type of types) {
      for (const locale of ["fr", "en"] as const) {
        const subject = getLegacyNotifySubject(type, locale);
        const html = buildLegacyNotifyEmailHtml(type, locale, 14);
        expect(subject).toContain("VaultKeepR");
        expect(html).toContain(`<html lang="${locale}"`);
        expect(html).toContain(
          locale === "fr"
            ? "Cet email ne contient aucune donnée sensible"
            : "This email contains no sensitive data"
        );
        expect(html).toContain("Decentralized. Private. Yours.");
      }
    }
    const criticalFr = buildLegacyNotifyEmailHtml("heartbeat_critical", "fr", 3);
    expect(criticalFr).toContain("Votre Héritage Se Déclenchera Bientôt");
    expect(criticalFr).toContain("jours restants");
    expect(criticalFr).toContain(">3<");
    const warningEn = buildLegacyNotifyEmailHtml("heartbeat_warning", "en", 14);
    expect(warningEn).toContain("Heartbeat Reminder");
    expect(warningEn).toContain("days remaining");
    expect(getLegacyNotifySubject("claim_ready", "fr")).toContain("prêt à être réclamé");
    expect(getLegacyNotifySubject("claim_ready", "en")).toContain("Ready to Claim");
    const claimFr = buildLegacyNotifyEmailHtml("claim_ready", "fr", 0);
    const claimEn = buildLegacyNotifyEmailHtml("claim_ready", "en", 0);
    expect(claimFr).toContain("Héritage prêt à être réclamé");
    expect(claimFr).not.toContain("Délai d'inactivité de votre héritage atteint");
    expect(claimEn).toContain("Legacy Ready to Claim");
    expect(claimEn).not.toContain("Legacy Inactivity Deadline Reached");
    for (const html of [claimFr, claimEn]) {
      expect(html).not.toContain("notre serveur le laisse");
      expect(html).not.toContain("our server lets them");
      expect(html).not.toContain("lien reçu par e-mail");
      expect(html).not.toContain("link received by email");
      expect(html).toContain("on-chain");
    }
    expect(claimFr).toContain("frais de réseau");
    expect(claimEn).toContain("network fees");
    expect(claimFr).toContain("localement dans votre navigateur");
    expect(claimEn).toContain("locally in your browser");
    expect(claimFr).toContain("ne reçoit ni votre clé de déchiffrement");
    expect(claimEn).toContain("never receives your decryption key");
    expect(claimFr).toContain("relais VaultKeepR peut la sponsoriser");
    expect(claimEn).toContain("VaultKeepR relay may sponsor it");
    const claimCriticalFr = buildLegacyNotifyEmailHtml("heartbeat_critical", "fr", 3);
    const claimCriticalEn = buildLegacyNotifyEmailHtml("heartbeat_critical", "en", 3);
    for (const html of [claimCriticalFr, claimCriticalEn]) {
      expect(html).not.toContain("notre serveur le laisse");
      expect(html).not.toContain("our server lets them");
      expect(html).not.toContain("lien reçu par e-mail");
      expect(html).not.toContain("link received by email");
    }
    expect(claimCriticalFr).toContain("localement dans son navigateur");
    expect(claimCriticalEn).toContain("locally in their browser");
  });

  it("escapes daysRemaining in legacy notifications", () => {
    const html = buildLegacyNotifyEmailHtml(
      "heartbeat_warning",
      "en",
      '<script>alert(1)</script>' as unknown as number
    );
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
  });
});

describe("premium license email", () => {
  it("localizes subject, greeting, key label, date and activation steps", () => {
    const fr = buildLicenseEmailHtml({
      locale: "fr",
      licenseKey: "VK-DEMO-1234-ABCD",
      premiumUntil: "2027-03-31",
      tier: "cloud_pro",
    });
    const en = buildLicenseEmailHtml({
      locale: "en",
      licenseKey: "VK-DEMO-1234-ABCD",
      premiumUntil: "2027-03-31",
      tier: "cloud_pro",
    });
    expect(fr).toContain("Merci pour votre achat !");
    expect(fr).toContain("Cloud Pro");
    expect(fr).toContain("Clé de licence");
    expect(fr).toContain("31 mars 2027");
    expect(fr).toContain("Comment activer");
    expect(fr).toContain("Extension : Paramètres › Premium › collez la clé puis « Activer la clé »");
    expect(fr).toContain("Web : ouvrez votre coffre avec la même adresse de compte que dans l’extension");
    expect(fr).toContain("Mobile : abonnez-vous dans l’application (App Store / Google Play)");
    expect(fr).not.toContain("Saisir la clé");
    expect(fr).not.toContain("How to activate");
    expect(en).toContain("Thank you for your purchase!");
    expect(en).toContain("Your <strong>Cloud Pro</strong> license is active.");
    expect(en).toContain("License key");
    expect(en).toContain("March 31, 2027");
    expect(en).toContain("How to activate");
    expect(en).toContain("Extension: Settings › Premium › paste the key, then “Activate key”");
    expect(en).toContain("Web: open your vault with the same account address you used in the extension");
    expect(en).toContain("Mobile: subscribe in the app (App Store / Google Play)");
    expect(en).not.toContain("Web / Extension →");
    expect(en).not.toContain("Activate License");
    expect(en).not.toContain("Comment activer");
    expect(getLicenseEmailSubject("fr", "cloud_pro")).toBe(
      "VaultKeepR Cloud Pro — Votre clé de licence"
    );
    expect(getLicenseEmailSubject("en", "premium")).toBe("VaultKeepR Premium — Your license key");
    expect(formatLicenseDate("2027-03-31", "fr")).toBe("31 mars 2027");
    expect(formatLicenseDate("2027-03-31", "en")).toBe("March 31, 2027");
  });

  it("escapes the license key and does not leak it in the hidden preheader", () => {
    const html = buildLicenseEmailHtml({
      locale: "en",
      licenseKey: "VK-<script>&",
      premiumUntil: "2027-03-31",
      tier: "ultimate",
    });
    expect(html).not.toContain("VK-<script>");
    expect(html).toContain("VK-&lt;script&gt;&amp;");
    const preheader = html.split('class="vk-body"')[0];
    expect(preheader).not.toContain("VK-");
  });
});

describe("vault deletion OTP email", () => {
  it("renders single-language FR and EN templates with account footer", () => {
    const fr = buildVaultDeleteOtpEmailHtml({
      locale: "fr",
      code: "482913",
      accountAddress: "0x1a2B3c4D5e6F7890AbCdEf1234567890aBcDeF12",
    });
    const en = buildVaultDeleteOtpEmailHtml({
      locale: "en",
      code: "482913",
      accountAddress: "0x1a2B3c4D5e6F7890AbCdEf1234567890aBcDeF12",
    });
    expect(fr).toContain("Demande de suppression de données");
    expect(fr).toContain("Votre code de vérification :");
    expect(fr).toContain("Valide pendant 10 minutes");
    expect(fr).toContain("Compte : ");
    expect(fr).toContain("0x1a2B…eF12");
    expect(fr).not.toContain("If you did not request this");
    expect(en).toContain("Data deletion request");
    expect(en).toContain("Your verification code:");
    expect(en).toContain("Valid for 10 minutes");
    expect(en).toContain("Account: ");
    expect(en).not.toContain("Demande de suppression");
    expect(en).toContain("482913");
    expect(getVaultDeleteSubject("fr")).toBe("VaultKeepR — Code de vérification");
    expect(getVaultDeleteSubject("en")).toBe("VaultKeepR — Verification code");
  });

  it("escapes code and account values", () => {
    const html = buildVaultDeleteOtpEmailHtml({
      locale: "en",
      code: "<b>123456</b>",
      accountAddress: '0x<script>"',
    });
    expect(html).not.toContain("<b>123456</b>");
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;b&gt;123456&lt;/b&gt;");
  });
});

describe("contact notification email", () => {
  it("localizes labels and escapes submitted fields", () => {
    const fr = buildContactEmailHtml({
      locale: "fr",
      name: "Camille <script>",
      email: "camille+test@example.test",
      message: "Ligne 1\nLigne <2> & suite",
    });
    const en = buildContactEmailHtml({
      locale: "en",
      name: "Camille <script>",
      email: "camille+test@example.test",
      message: "Line 1\nLine <2>",
    });
    expect(fr).toContain("Nouveau message de contact");
    expect(fr).toContain("Nom");
    expect(fr).toContain("E-mail");
    expect(fr).toContain("Répondez directement à cet e-mail pour répondre à l&#39;expéditeur.");
    expect(fr).toContain("Ligne 1<br>Ligne &lt;2&gt; &amp; suite");
    expect(en).toContain("New contact message");
    expect(en).toContain("Name");
    expect(en).toContain("Reply directly to this email to answer the sender.");
    expect(en).toContain("Line 1<br>Line &lt;2&gt;");
    expect(fr).not.toContain("<script>");
    expect(fr).not.toContain("Ligne <2>");
    expect(getContactEmailSubject({ name: "A\r\nB", email: "x@y.z" })).toBe(
      "[VaultKeepR Contact] A B <x@y.z>"
    );
  });
});

describe("enterprise magic-link emails", () => {
  it("renders console and admin kinds in FR and EN with branded theme", () => {
    const link = "https://vaultkeepr.xyz/console/verify?token=abc&x=1";
    for (const kind of ["console", "admin"] as MagicLinkKind[]) {
      for (const locale of ["fr", "en"] as const) {
        const html = buildMagicLinkEmailHtml({ kind, locale, link, year: 2026 });
        const text = buildMagicLinkText({ kind, locale, link, year: 2026 });
        expect(html).toContain(`<html lang="${locale}"`);
        expect(html).toContain("https://vaultkeepr.xyz/console/verify?token=abc&amp;x=1");
        expect(html).toContain("© 2026 VaultKeepR.");
        expect(html).not.toContain("app.vaultkeepr.xyz");
        expect(text).toContain(link);
        expect(text).toContain("© 2026 VaultKeepR.");
        expect(getMagicLinkSubject(kind, locale)).toContain("VaultKeepR");
      }
    }
    const consoleFr = buildMagicLinkEmailHtml({ kind: "console", locale: "fr", link, year: 2026 });
    const consoleEn = buildMagicLinkEmailHtml({ kind: "console", locale: "en", link, year: 2026 });
    const adminEn = buildMagicLinkEmailHtml({ kind: "admin", locale: "en", link, year: 2026 });
    expect(consoleFr).toContain("Lien de connexion");
    expect(consoleFr).toContain("Console Admin");
    expect(consoleEn).toContain("Sign-in link");
    expect(consoleEn).toContain("IT admin dashboard");
    expect(adminEn).toContain("Platform operator sign-in");
    expect(adminEn).toContain("Platform Operator");
    expect(consoleEn).not.toContain("Connexion opérateur");
    for (const html of [
      buildMagicLinkEmailHtml({ kind: "console", locale: "fr", link, year: 2026 }),
      buildMagicLinkEmailHtml({ kind: "console", locale: "en", link, year: 2026 }),
      buildMagicLinkEmailHtml({ kind: "admin", locale: "fr", link, year: 2026 }),
      buildMagicLinkEmailHtml({ kind: "admin", locale: "en", link, year: 2026 }),
    ]) {
      expect(html).not.toContain("Zero-knowledge");
      expect(html).not.toContain("aucun secret n'est contenu");
      expect(html).not.toContain("no secret is contained");
      expect(html).toMatch(/usage unique|single-use/);
      expect(html).toMatch(/personnel|personal/);
      expect(html).toMatch(/Aucun mot de passe ni clé de coffre|No vault password or key/);
    }
    for (const text of [
      buildMagicLinkText({ kind: "console", locale: "fr", link, year: 2026 }),
      buildMagicLinkText({ kind: "admin", locale: "en", link, year: 2026 }),
    ]) {
      expect(text).not.toContain("Zero-knowledge");
      expect(text).not.toContain("aucun secret n'est contenu");
      expect(text).not.toContain("no secret is contained");
    }
  });
});
