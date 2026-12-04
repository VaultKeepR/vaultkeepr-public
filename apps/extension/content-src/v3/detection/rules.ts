











import {
  rule,
  type FathomContext,
  type FathomPredicate,
  type FathomRule,
  type FormIntent } from
"./fathom";
import { parseAutocompleteTokens } from "../../autofill/field-qualifiers";



const AND = (...ps: FathomPredicate[]): FathomPredicate => (ctx) =>
ps.every((p) => p(ctx));
const OR = (...ps: FathomPredicate[]): FathomPredicate => (ctx) =>
ps.some((p) => p(ctx));
const NOT = (p: FathomPredicate): FathomPredicate => (ctx) => !p(ctx);

type TextSource = (ctx: FathomContext) => string;
const KW = (kw: string | RegExp, sources: TextSource[]): FathomPredicate =>
(ctx) => {
  const regex = typeof kw === "string" ? new RegExp(kw, "i") : kw;
  // An exact submit verb applies to one control, not the concatenation of
  // every control (e.g. "Log in | Cancel"). Keep buttonTexts' public format.
  return sources.some((src) => {
    const texts = src === buttonTxt ? src(ctx).split("|") : [src(ctx)];
    return texts.some((text) => regex.test(text.trim()));
  });
};


const buttonTxt = (ctx: FathomContext) => ctx.buttonTexts;
const headingTxt = (ctx: FathomContext) => ctx.headings;
const pageTitle = (ctx: FathomContext) => ctx.pageTitle;
const metaTxt = (ctx: FathomContext) => ctx.meta;
const allText = (ctx: FathomContext) =>
[ctx.buttonTexts, ctx.headings, ctx.pageTitle, ctx.meta].join(" | ");
const url = (ctx: FathomContext) => ctx.pageUrl;
const fieldAttrs = (ctx: FathomContext) => ctx.attrs;

const loginByButtonExact: FathomPredicate = KW(
  /^(sign\s*in|log\s*in|sign\s*on|log\s*on|se\s*connecter|connexion|connectez[-\s]*vous|s'?identifier|identifiez[-\s]*vous|authentification|anmelden|einloggen)$/,
  [buttonTxt]
);

const IDENTITY_FIELD_KW = /(\baddress\b|\bcity\b|\bstate\b|\bzip\b|\bpostal\b|\bcountry\b|\bphone\b|\bfirst[-_ ]?name\b|\blast[-_ ]?name\b|\bbirth\b|\bgender\b|\badresse\b|\bville\b|\btelephone\b|\bprenom\b|\bnom\s*de\s*famille\b|\bnomcomplet\b|\bcode\s*postal\b|\bpays\b|\bdate\s*de\s*naissance\b)/i;

const notContactOrJobContext: FathomPredicate = NOT(
  KW(/(contact|contactez|nous\s*contacter|get\s*in\s*touch|job|career|candidat|recrutement|hiring)/i, [
  headingTxt,
  pageTitle]
  )
);






const loginByButton: FathomRule = rule(
  "login",
  loginByButtonExact,
  8,
  "login-button-exact"
);




const loginByOAuthButton: FathomRule = rule(
  "login",
  KW(/(sign\s*in\s+with|continue\s+with|connexion\s+avec|connecter\s+avec|continuer\s+avec|anmelden\s+mit)/, [
  buttonTxt]
  ),
  7,
  "login-oauth-button"
);





const loginByOAuthContext: FathomRule = rule(
  "login",
  (ctx) => ctx.hasOAuth && ctx.passwordCount >= 1,
  4,
  "login-oauth-context"
);




const loginByHeading: FathomRule = rule(
  "login",
  KW(/(sign\s*in|signin|log\s*in|login|log[-\s]?on|authenticate|(?<!tax\s)(?<!fiscale\s)identification|se\s*connecter|connexion|s'?identifier|anmelden|einloggen|welcome\s*back|bon\s*retour|acces\s*par\s*mot\s*de\s*passe)/, [
  headingTxt,
  pageTitle]
  ),
  6,
  "login-heading"
);




const loginByUrl: FathomRule = rule(
  "login",
  KW(/(\/login|\/signin|\/sign-in|\/log-in|\/logon|\/auth|\/authenticate|\/connexion|\/se-connecter|\/anmelden|\/einloggen|\/accounts\/login|\/i\/flow\/login|\/i\/jf\/onboarding|\/LoginMDP|\/login\.php|\/welcome\/signup|\/signup\/|\/welcome\/signin|\/signin\/|\/oauth\/|\/sessions\/)([\/?#]|$)/, [
  url]
  ),
  7,
  "login-url"
);




const loginByTitle: FathomRule = rule(
  "login",
  KW(/(sign\s*in|log\s*in|login|se\s*connecter|connexion|s'?identifier|anmelden)/, [
  pageTitle]
  ),
  5,
  "login-title"
);




const loginByRememberMe: FathomRule = rule(
  "login",
  AND(
    (ctx) => ctx.hasRememberMe,
    (ctx) => ctx.passwordCount === 1
  ),
  6,
  "login-remember-me"
);




const loginByMeta: FathomRule = rule(
  "login",
  KW(/(sign\s*in|log\s*in|login|se\s*connecter|connexion|anmelden)/, [metaTxt]),
  3,
  "login-meta"
);




const loginByUrlSocial: FathomRule = rule(
  "login",
  KW(/\/accounts\/login|\/i\/flow\/login/, [url]),
  6,
  "login-url-social"
);






const hasPasswordInput: FathomPredicate = (ctx) => ctx.passwordCount >= 1;

const signupByButton: FathomRule = rule(
  "signup",
  AND(
    KW(/^(sign\s*up|create\s*account|create\s*an?\s*account|register|registration|inscription|s'?inscrire|creer\s+(?:mon|ton|son|votre|un|une|le|la|mes|tes|ses|nos|vos)?\s*compte|nouveau\s*compte|join|get\s*started|start|commencer|demarrer|registrieren|konto\s*erstellen)$/, [
    buttonTxt]
    ),
    hasPasswordInput
  ),
  8,
  "signup-button-exact"
);




const signupByHeading: FathomRule = rule(
  "signup",
  AND(
    KW(/(sign\s*up|create\s*(?:your\s*|an?\s*)?account|register|registration|inscription|creer\s*(?:mon|votre|un|une)?\s*compte|nouveau\s*compte|join\s*(?:us|now|free)|get\s*started|free\s*trial|commencer|registrieren)/, [
    headingTxt,
    pageTitle]
    ),
    hasPasswordInput,
    NOT(KW(/newsletter|mailing\s*list|subscribe|s'abonner|abonnez[-\s]*vous|bulletin/, [
    headingTxt,
    pageTitle,
    fieldAttrs]
    ))
  ),
  6,
  "signup-heading"
);




const signupByUrl: FathomRule = rule(
  "signup",
  KW(/(\/signup|\/sign-up|\/register|\/registration|\/join|\/create-account|\/inscription|\/creer-compte|\/registrieren|\/konto-erstellen|\/i\/flow\/signup)([\/?#]|$)/, [
  url]
  ),
  12,
  "signup-url"
);





const signupByPasswordCount: FathomRule = rule(
  "signup",
  (ctx) => ctx.passwordCount >= 2 && !ctx.hasRememberMe && !/\/i\/flow\/(login|signup)/.test(ctx.pageUrl),
  7,
  "signup-two-passwords"
);




const signupByAutocomplete: FathomRule = rule(
  "signup",
  AND(
    (ctx) => parseAutocompleteTokens(ctx.autocomplete).includes("new-password"),
    NOT(loginByButtonExact)
  ),
  9,
  "signup-new-password-ac"
);




const signupByFields: FathomRule = rule(
  "signup",
  AND(
    KW(/(first[-_ ]?name|last[-_ ]?name|prenom|nom\s*de\s*famille|nomcomplet|full[-_ ]?name|birth\s*date|date\s*de\s*naissance|gender|sexe)/, [
    fieldAttrs]
    ),
    notContactOrJobContext
  ),
  4,
  "signup-fields"
);





const signupBySingleNewPassword: FathomRule = rule(
  "signup",
  AND(
    (ctx) => parseAutocompleteTokens(ctx.autocomplete).includes("new-password") && !parseAutocompleteTokens(ctx.autocomplete).includes("current-password"),
    (ctx) => ctx.passwordCount === 1,
    NOT(loginByButtonExact)
  ),
  8,
  "signup-single-new-pw"
);






const signupByTwitterRedirect: FathomRule = rule(
  "signup",
  (ctx) => /\/i\/jf\/onboarding/.test(ctx.pageUrl) && /mode=signup/.test(ctx.pageUrl),
  20,
  "signup-twitter-redirect"
);







const changePwByButton: FathomRule = rule(
  "changePassword",
  KW(/^(change\s*password|reset\s*password|update\s*password|save\s*password|set\s*password|forgot\s*password|forgot\s*your\s*password|changer\s*le\s*mot\s*de\s*passe|reinitialiser(?:\s*le\s*mot\s*de\s*passe)?|mot\s*de\s*passe\s*oublie|nouveau\s*mot\s*de\s*passe|definir\s*un\s*mot\s*de\s*passe|passwort\s*vergessen|passwort\s*zurucksetzen|passwort\s*zuruecksetzen|passwort\s*andern|passwort\s*aendern|neues\s*passwort\s*festlegen)$/, [
  buttonTxt,
  pageTitle]
  ),
  9,
  "change-password-button"
);





const changePwByHeading: FathomRule = rule(
  "changePassword",
  KW(/(forgot\s*(?:your\s*)?password|reset\s*(?:your\s*)?password|change\s*(?:your\s*)?password|update\s*(?:your\s*)?password|reinitialiser\s*le\s*mot\s*de\s*passe|mot\s*de\s*passe\s*oublie|changer\s*le\s*mot\s*de\s*passe|nouveau\s*mot\s*de\s*passe|passwort\s*vergessen|passwort\s*zurucksetzen|passwort\s*zuruecksetzen)/, [
  headingTxt]
  ),
  7,
  "change-password-heading"
);





const changePwByUrl: FathomRule = rule(
  "changePassword",
  KW(/(\/forgot-password|\/reset-password|\/change-password|\/mot-de-passe-oublie|\/reinitialiser|\/nouveau-mot-de-passe|\/passwort-vergessen|\/passwort-zuruecksetzen|\/passwort-aendern|\/neues-passwort|\/settings\/security|\/settings\/password|\/password\/change)([\/?#]|$)/, [
  url]
  ),
  10,
  "change-password-url"
);




const changePwByFields: FathomRule = rule(
  "changePassword",
  KW(/(current\s*password|current\s*pass|old\s*password|ancien\s*mot\s*de\s*pass|confirm\s*password|confirm\s*pass|confirmer\s*le\s*mot\s*de\s*passe|new\s*password|new\s*pass|nouveau\s*mot\s*de\s*passe|nouvelle\s*mot\s*de\s*passe|aktuelles\s*passwort|neues\s*passwort)/, [
  fieldAttrs]
  ),
  8,
  "change-password-fields"
);





const changePwByAutocomplete: FathomRule = rule(
  "changePassword",
  (ctx) => ctx.passwordCount >= 2 && ctx.hasRememberMe === false && parseAutocompleteTokens(ctx.autocomplete).includes("current-password"),
  8,
  "change-password-2pw"
);






const checkoutByButton: FathomRule = rule(
  "checkout",
  KW(/^(place\s*order|complete\s*(?:your\s*)?order|complete\s*purchase|pay\s*now|pay\s*$|checkout|check\s*out|submit\s*order|buy\s*now|finalize\s*order|complete\s*payment|valider\s*la\s*commande|finaliser\s*la\s*commande|commander|payer|bestellen|zahlung\s*abschliessen)$/, [
  buttonTxt]
  ),
  9,
  "checkout-button"
);




const checkoutByHeading: FathomRule = rule(
  "checkout",
  KW(/(checkout|check[-\s]?out|payment|payment\s*details|billing\s*address|shipping\s*address|order\s*summary|cart\s*summary|paiement|adresse\s*de\s*facturation|adresse\s*de\s*livraison|kasse|zahlung|bestellung|rechnungsadresse)/, [
  headingTxt,
  pageTitle]
  ),
  6,
  "checkout-heading"
);




const checkoutByUrl: FathomRule = rule(
  "checkout",
  KW(/(\/checkout|\/check-out|\/payment)([\/?#]|$)/, [
  url]
  ),
  7,
  "checkout-url"
);




const checkoutByCCAutocomplete: FathomRule = rule(
  "checkout",
  (ctx) => /cc-(number|exp|csc|name)/.test(ctx.autocomplete),
  9,
  "checkout-cc-autocomplete"
);




const checkoutByCCFields: FathomRule = rule(
  "checkout",
  AND(
    KW(/(card\s*number|cc\s*num|cvv|cvc|csc|expir|expiry|expiration|credit\s*card|debit\s*card|carte\s*bancaire|numero\s*de\s*carte|kreditkarte)/, [
    fieldAttrs]
    ),
    NOT(KW(/gift\s*card|carte\s*cadeau|geschenkkarte/i, [fieldAttrs]))
  ),
  6,
  "checkout-cc-fields"
);




const checkoutByIbanField: FathomRule = rule(
  "checkout",
  AND(
    KW(/(\biban\b|\bbic\b|\bswift\b|\bsepa\b|\brouting\s*number\b|\bsort\s*code\b|\brib\b|\bblz\b|\bbank\s*account\b)/i, [
    fieldAttrs]
    ),
    NOT(KW(/(coordonnees|banking\s*details|account\s*details|rib|profile|profil|identite|identity)/, [
    headingTxt,
    pageTitle]
    ))
  ),
  6,
  "checkout-iban-field"
);







const identityByFieldCount: FathomRule = rule(
  "identity",
  AND(
    (ctx) => ctx.textFieldCount >= 4 && ctx.passwordCount <= 1,
    KW(IDENTITY_FIELD_KW, [fieldAttrs]),
    notContactOrJobContext
  ),
  5,
  "identity-many-fields"
);





const identityByFields: FathomRule = rule(
  "identity",
  AND(
    KW(IDENTITY_FIELD_KW, [
    fieldAttrs,
    headingTxt]
    ),
    (ctx) => ctx.passwordCount === 0,
    notContactOrJobContext
  ),
  5,
  "identity-fields"
);





const identityByHeading: FathomRule = rule(
  "identity",
  KW(/(personal\s*information|account\s*information|your\s*profile|identity|about\s*you\b|coordonnees|informations\s*personnelles|votre\s*profil|persoentliche\s*daten|profil\s*erstellen)/i, [
  headingTxt,
  pageTitle]
  ),
  6,
  "identity-heading"
);








export const DEFAULT_RULES: readonly FathomRule[] = Object.freeze([

loginByButton,
loginByOAuthButton,
loginByOAuthContext,
loginByHeading,
loginByUrl,
loginByUrlSocial,
loginByTitle,
loginByRememberMe,
loginByMeta,

signupByButton,
signupByHeading,
signupByUrl,
signupByPasswordCount,
signupByAutocomplete,
signupByFields,
signupBySingleNewPassword,
signupByTwitterRedirect,

changePwByButton,
changePwByHeading,
changePwByUrl,
changePwByFields,
changePwByAutocomplete,

checkoutByButton,
checkoutByHeading,
checkoutByUrl,
checkoutByCCAutocomplete,
checkoutByCCFields,
checkoutByIbanField,

identityByFieldCount,
identityByFields,
identityByHeading]
);

export const TOTAL_RULES = DEFAULT_RULES.length;


export type { FormIntent };