












import { isLikelySearchOrFilterInput, isLoginField } from "./login-detect";
import { detectCardField } from "./card-detect";
import { detectIdentityField } from "./identity-detect";





export interface FieldSample {

  label: string;

  site: string;

  attrs: {
    tagName: "input" | "select" | "textarea";
    type?: string;
    name?: string;
    id?: string;
    autocomplete?: string;
    placeholder?: string;
    ariaLabel?: string;

    labelText?: string;

    labelTopText?: string;
  };

  expected:
  "login" |
  "password" |
  "email" |
  "firstName" |
  "lastName" |
  "middleName" |
  "fullName" |
  "phone" |
  "address" |
  "address2" |
  "address3" |
  "zip" |
  "city" |
  "state" |
  "country" |
  "company" |
  "title" |
  "gender" |
  "jobTitle" |
  "department" |
  "bankAccount" |
  "routingNumber" |
  "iban" |
  "bic" |
  "vat" |
  "occupation" |
  "cardNumber" |
  "cardExpiry" |
  "cardExpiryMonth" |
  "cardExpiryYear" |
  "cardCvv" |
  "cardHolder" |
  "cardType" |
  "birthDate" |
  "civility" |
  "ignore" |
  "alias" |
  "search" |
  "captcha";
}

export const TRAINING_DATASET: FieldSample[] = [



{
  label: "Standard username",
  site: "github.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "login",
    id: "login_field",
    autocomplete: "username",
    placeholder: "Username or email address"
  },
  expected: "login"
},
{
  label: "Email login",
  site: "google.com",
  attrs: {
    tagName: "input",
    type: "email",
    name: "identifier",
    id: "identifierId",
    autocomplete: "username",
    placeholder: ""
  },
  expected: "login"
},
{
  label: "French login",
  site: "impots.gouv.fr",
  attrs: {
    tagName: "input",
    type: "text",
    name: "identifiant",
    id: "identifiant",
    placeholder: "Numero fiscal"
  },
  expected: "login"
},
{
  label: "French email login",
  site: "laposte.fr",
  attrs: {
    tagName: "input",
    type: "email",
    name: "email",
    id: "email",
    placeholder: "Adresse email"
  },
  expected: "login"
},
{
  label: "Standard password",
  site: "github.com",
  attrs: {
    tagName: "input",
    type: "password",
    name: "password",
    id: "password",
    autocomplete: "current-password"
  },
  expected: "password"
},
{
  label: "New password (signup)",
  site: "example.com",
  attrs: {
    tagName: "input",
    type: "password",
    name: "new_password",
    id: "new_password",
    autocomplete: "new-password"
  },
  expected: "password"
},
{
  label: "Confirm password",
  site: "example.com",
  attrs: {
    tagName: "input",
    type: "password",
    name: "password_confirm",
    id: "password_confirm",
    placeholder: "Confirm password"
  },
  expected: "password"
},
{
  label: "Login userid",
  site: "twitter.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "session[username_or_email]",
    id: "username_or_email",
    autocomplete: "username"
  },
  expected: "login"
},
{
  label: "Login x-username",
  site: "twitter.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "text",
    id: "layers-username",
    autocomplete: "username"
  },
  expected: "login"
},
{
  label: "Login account",
  site: "microsoft.com",
  attrs: {
    tagName: "input",
    type: "email",
    name: "loginfmt",
    id: "i0116",
    autocomplete: "email"
  },
  expected: "login"
},
{
  label: "Login member",
  site: "medium.com",
  attrs: {
    tagName: "input",
    type: "email",
    name: "email",
    id: "email",
    placeholder: "Your email"
  },
  expected: "login"
},
{
  label: "Login logon",
  site: "old-site.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "logon",
    id: "logon-field",
    placeholder: "User ID"
  },
  expected: "login"
},
{
  label: "Login webauthn hint",
  site: "passkeys.dev",
  attrs: {
    tagName: "input",
    type: "text",
    name: "username",
    id: "username",
    autocomplete: "webauthn"
  },
  expected: "login"
},




{
  label: "Credential field (fuzzy)",
  site: "generic-login.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "credential",
    id: "credential",
    placeholder: "Credential"
  },
  expected: "login"
},
{
  label: "User identifier (fuzzy)",
  site: "custom-portal.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "userIdentifier",
    id: "userIdentifier",
    placeholder: "User ID"
  },
  expected: "login"
},
{
  label: "Auth ID (fuzzy)",
  site: "auth-portal.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "auth-id",
    id: "auth-id",
    placeholder: "Auth ID"
  },
  expected: "login"
},
{
  label: "Session field (fuzzy via camelCase)",
  site: "session-site.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "sessionLogin",
    id: "sessionLogin",
    placeholder: ""
  },
  expected: "login"
},
{
  label: "User field name=usr (fuzzy lev dist 1)",
  site: "short-field.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "usr",
    id: "usr",
    placeholder: ""
  },
  expected: "login"
},
{
  label: "Signin field (fuzzy via underscore)",
  site: "custom-login.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "signin_field",
    id: "signin_field",
    placeholder: ""
  },
  expected: "login"
},
{
  label: "Acct name (fuzzy lev dist 2 from account)",
  site: "bank.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "acct",
    id: "acct",
    placeholder: ""
  },
  expected: "login"
},




{
  label: "Seach typo (fuzzy should also ignore)",
  site: "typo.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "seach",
    id: "seach",
    placeholder: "Search products"
  },
  expected: "ignore"
},
{
  label: "Filtr (fuzzy ignore for filter)",
  site: "filter-site.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "filtr",
    id: "filtr",
    placeholder: "Filtrer"
  },
  expected: "ignore"
},
{
  label: "Coupn code (fuzzy ignore for coupon)",
  site: "shop.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "coupn",
    id: "coupn",
    placeholder: "Code promo"
  },
  expected: "ignore"
},




{
  label: "PS: Address alias (SHOULD IGNORE)",
  site: "lepetitvapoteur.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "alias",
    id: "alias",
    placeholder: "",
    labelText: "Nom de cette adresse (ex: chez moi, au boulot, ...)"
  },
  expected: "ignore"
},
{
  label: "PS: Last name",
  site: "lepetitvapoteur.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "lastname",
    id: "lastname",
    placeholder: "",
    labelText: "Nom"
  },
  expected: "lastName"
},
{
  label: "PS: First name",
  site: "lepetitvapoteur.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "firstname",
    id: "firstname",
    placeholder: "",
    labelText: "Prenom"
  },
  expected: "firstName"
},
{
  label: "PS: Address line 1",
  site: "lepetitvapoteur.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "address1",
    id: "address1",
    placeholder: "",
    labelText: "Adresse"
  },
  expected: "address"
},
{
  label: "PS: Address line 2",
  site: "lepetitvapoteur.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "address2",
    id: "address2",
    placeholder: "",
    labelText: ""
  },
  expected: "address2"
},
{
  label: "PS: Postal code",
  site: "lepetitvapoteur.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "postcode",
    id: "postcode",
    placeholder: "",
    labelText: "Code Postal"
  },
  expected: "zip"
},
{
  label: "PS: City (select)",
  site: "lepetitvapoteur.com",
  attrs: { tagName: "select", name: "city", id: "city", labelText: "Ville" },
  expected: "city"
},
{
  label: "PS: Country (select)",
  site: "lepetitvapoteur.com",
  attrs: {
    tagName: "select",
    name: "id_country",
    id: "id_country",
    labelText: "Pays"
  },
  expected: "country"
},
{
  label: "PS: Phone",
  site: "lepetitvapoteur.com",
  attrs: {
    tagName: "input",
    type: "tel",
    name: "phone_mobile",
    id: "phone_mobile",
    placeholder: "",
    labelText: "Telephone"
  },
  expected: "phone"
},




{
  label: "WC: First name",
  site: "woocommerce.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "billing_first_name",
    id: "billing_first_name",
    autocomplete: "given-name",
    placeholder: ""
  },
  expected: "firstName"
},
{
  label: "WC: Last name",
  site: "woocommerce.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "billing_last_name",
    id: "billing_last_name",
    autocomplete: "family-name",
    placeholder: ""
  },
  expected: "lastName"
},
{
  label: "WC: Address",
  site: "woocommerce.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "billing_address_1",
    id: "billing_address_1",
    autocomplete: "address-line1",
    placeholder: "House number and street name"
  },
  expected: "address"
},
{
  label: "WC: Address 2",
  site: "woocommerce.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "billing_address_2",
    id: "billing_address_2",
    autocomplete: "address-line2",
    placeholder: "Apartment, suite, unit, etc."
  },
  expected: "address2"
},
{
  label: "WC: City",
  site: "woocommerce.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "billing_city",
    id: "billing_city",
    autocomplete: "address-level2"
  },
  expected: "city"
},
{
  label: "WC: Postcode",
  site: "woocommerce.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "billing_postcode",
    id: "billing_postcode",
    autocomplete: "postal-code"
  },
  expected: "zip"
},
{
  label: "WC: Phone",
  site: "woocommerce.com",
  attrs: {
    tagName: "input",
    type: "tel",
    name: "billing_phone",
    id: "billing_phone",
    autocomplete: "tel"
  },
  expected: "phone"
},
{
  label: "WC: Email",
  site: "woocommerce.com",
  attrs: {
    tagName: "input",
    type: "email",
    name: "billing_email",
    id: "billing_email",
    autocomplete: "email"
  },
  expected: "email"
},
{
  label: "WC: Country",
  site: "woocommerce.com",
  attrs: {
    tagName: "select",
    name: "billing_country",
    id: "billing_country",
    autocomplete: "country"
  },
  expected: "country"
},
{
  label: "WC: State",
  site: "woocommerce.com",
  attrs: {
    tagName: "select",
    name: "billing_state",
    id: "billing_state",
    autocomplete: "address-level1"
  },
  expected: "state"
},




{
  label: "Shopify: First name",
  site: "shopify.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "checkout[shipping_address][first_name]",
    id: "checkout_shipping_address_first_name",
    autocomplete: "shipping given-name",
    placeholder: "First name"
  },
  expected: "firstName"
},
{
  label: "Shopify: Last name",
  site: "shopify.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "checkout[shipping_address][last_name]",
    id: "checkout_shipping_address_last_name",
    autocomplete: "shipping family-name",
    placeholder: "Last name"
  },
  expected: "lastName"
},
{
  label: "Shopify: Address",
  site: "shopify.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "checkout[shipping_address][address1]",
    id: "checkout_shipping_address_address1",
    autocomplete: "shipping address-line1",
    placeholder: "Address"
  },
  expected: "address"
},
{
  label: "Shopify: City",
  site: "shopify.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "checkout[shipping_address][city]",
    id: "checkout_shipping_address_city",
    autocomplete: "shipping address-level2",
    placeholder: "City"
  },
  expected: "city"
},
{
  label: "Shopify: ZIP",
  site: "shopify.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "checkout[shipping_address][zip]",
    id: "checkout_shipping_address_zip",
    autocomplete: "shipping postal-code",
    placeholder: "ZIP code"
  },
  expected: "zip"
},
{
  label: "Shopify: State/Province",
  site: "shopify.com",
  attrs: {
    tagName: "select",
    name: "checkout[shipping_address][province]",
    id: "checkout_shipping_address_province",
    autocomplete: "shipping address-level1"
  },
  expected: "state"
},




{
  label: "DE: Vorname",
  site: "otto.de",
  attrs: {
    tagName: "input",
    type: "text",
    name: "vorname",
    id: "vorname",
    placeholder: "Vorname"
  },
  expected: "firstName"
},
{
  label: "DE: Nachname",
  site: "otto.de",
  attrs: {
    tagName: "input",
    type: "text",
    name: "nachname",
    id: "nachname",
    placeholder: "Nachname"
  },
  expected: "lastName"
},
{
  label: "DE: Strasse",
  site: "otto.de",
  attrs: {
    tagName: "input",
    type: "text",
    name: "strasse",
    id: "strasse",
    placeholder: "Straße und Hausnummer"
  },
  expected: "address"
},
{
  label: "DE: PLZ",
  site: "otto.de",
  attrs: {
    tagName: "input",
    type: "text",
    name: "plz",
    id: "plz",
    placeholder: "PLZ"
  },
  expected: "zip"
},
{
  label: "DE: Ort",
  site: "otto.de",
  attrs: {
    tagName: "input",
    type: "text",
    name: "ort",
    id: "ort",
    placeholder: "Ort"
  },
  expected: "city"
},
{
  label: "DE: Telefon",
  site: "otto.de",
  attrs: {
    tagName: "input",
    type: "tel",
    name: "telefon",
    id: "telefon",
    placeholder: "Telefonnummer"
  },
  expected: "phone"
},
{
  label: "DE: Firma",
  site: "otto.de",
  attrs: {
    tagName: "input",
    type: "text",
    name: "firma",
    id: "firma",
    placeholder: "Firma"
  },
  expected: "company"
},
{
  label: "DE: Land",
  site: "otto.de",
  attrs: { tagName: "select", name: "land", id: "land" },
  expected: "country"
},




{
  label: "ES: Nombre",
  site: "elcorteingles.es",
  attrs: {
    tagName: "input",
    type: "text",
    name: "nombre",
    id: "nombre",
    placeholder: "Nombre"
  },
  expected: "firstName"
},
{
  label: "ES: Apellidos",
  site: "elcorteingles.es",
  attrs: {
    tagName: "input",
    type: "text",
    name: "apellidos",
    id: "apellidos",
    placeholder: "Apellidos"
  },
  expected: "lastName"
},
{
  label: "ES: Domicilio",
  site: "elcorteingles.es",
  attrs: {
    tagName: "input",
    type: "text",
    name: "domicilio",
    id: "direccion",
    placeholder: "Direccion"
  },
  expected: "address"
},
{
  label: "ES: Codigo Postal",
  site: "elcorteingles.es",
  attrs: {
    tagName: "input",
    type: "text",
    name: "cp",
    id: "codigo-postal",
    placeholder: "CP"
  },
  expected: "zip"
},
{
  label: "ES: Provincia",
  site: "elcorteingles.es",
  attrs: {
    tagName: "input",
    type: "text",
    name: "provincia",
    id: "provincia",
    placeholder: "Provincia"
  },
  expected: "state"
},
{
  label: "IT: Nome",
  site: "amazon.it",
  attrs: {
    tagName: "input",
    type: "text",
    name: "nome",
    id: "nome",
    placeholder: "Nome"
  },
  expected: "firstName"
},
{
  label: "IT: Cognome",
  site: "amazon.it",
  attrs: {
    tagName: "input",
    type: "text",
    name: "cognome",
    id: "cognome",
    placeholder: "Cognome"
  },
  expected: "lastName"
},
{
  label: "IT: Cellulare",
  site: "amazon.it",
  attrs: {
    tagName: "input",
    type: "tel",
    name: "cellulare",
    id: "cellulare",
    placeholder: "Cellulare"
  },
  expected: "phone"
},
{
  label: "IT: CAP",
  site: "amazon.it",
  attrs: {
    tagName: "input",
    type: "text",
    name: "cap",
    id: "cap",
    placeholder: "CAP"
  },
  expected: "zip"
},




{
  label: "Stripe: Card number",
  site: "stripe.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "cardnumber",
    id: "card-number",
    autocomplete: "cc-number",
    placeholder: "Card number"
  },
  expected: "cardNumber"
},
{
  label: "Stripe: Expiry",
  site: "stripe.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "cc-exp",
    id: "card-expiry",
    autocomplete: "cc-exp",
    placeholder: "MM / YY"
  },
  expected: "cardExpiry"
},
{
  label: "Stripe: CVC",
  site: "stripe.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "cvc",
    id: "card-cvc",
    autocomplete: "cc-csc",
    placeholder: "CVC"
  },
  expected: "cardCvv"
},
{
  label: "Stripe: Name on card",
  site: "stripe.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "ccname",
    id: "cc-name",
    autocomplete: "cc-name",
    placeholder: "Name on card"
  },
  expected: "cardHolder"
},
{
  label: "Stripe: Expiry month (split)",
  site: "stripe.com",
  attrs: {
    tagName: "select",
    name: "expiry-month",
    id: "card-expiry-month",
    autocomplete: "cc-exp-month"
  },
  expected: "cardExpiry"
},
{
  label: "Stripe: Expiry year (split)",
  site: "stripe.com",
  attrs: {
    tagName: "select",
    name: "expiry-year",
    id: "card-expiry-year",
    autocomplete: "cc-exp-year"
  },
  expected: "cardExpiry"
},




{
  label: "CKO: Card number",
  site: "checkout.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "",
    id: "checkout-frames-card-number",
    autocomplete: "cc-number",
    placeholder: "Numero de carte",
    ariaLabel: "Card number"
  },
  expected: "cardNumber"
},
{
  label: "CKO: Expiry",
  site: "checkout.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "",
    id: "checkout-frames-expiry-date",
    autocomplete: "cc-exp",
    placeholder: "MM/AA",
    ariaLabel: "Expiry date"
  },
  expected: "cardExpiry"
},
{
  label: "CKO: CVV",
  site: "checkout.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "",
    id: "checkout-frames-cvv",
    autocomplete: "cc-csc",
    placeholder: "CVV",
    ariaLabel: "Security code"
  },
  expected: "cardCvv"
},




{
  label: "Card num heuristic",
  site: "generic-checkout.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "cc_number",
    id: "cc_number",
    placeholder: "Credit Card Number"
  },
  expected: "cardNumber"
},
{
  label: "Card CVV heuristic",
  site: "generic-checkout.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "cvv",
    id: "cvv",
    placeholder: "CVV"
  },
  expected: "cardCvv"
},
{
  label: "Card holder heuristic",
  site: "generic-checkout.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "cardholder_name",
    id: "cardholder",
    placeholder: "Nom du titulaire"
  },
  expected: "cardHolder"
},


{
  label: "Card expiry month select",
  site: "checkout.com",
  attrs: {
    tagName: "select",
    name: "exp_month",
    id: "exp-month",
    autocomplete: "cc-exp-month"
  },
  expected: "cardExpiryMonth"
},
{
  label: "Card expiry year select",
  site: "checkout.com",
  attrs: {
    tagName: "select",
    name: "exp_year",
    id: "exp-year",
    autocomplete: "cc-exp-year"
  },
  expected: "cardExpiryYear"
},
{
  label: "Card expiry month FR placeholder",
  site: "fr-checkout.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "month",
    placeholder: "Mois"
  },
  expected: "cardExpiryMonth"
},
{
  label: "Card expiry year FR placeholder",
  site: "fr-checkout.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "year",
    placeholder: "Annee"
  },
  expected: "cardExpiryYear"
},
{
  label: "Card expiry month DE",
  site: "de-checkout.com",
  attrs: {
    tagName: "select",
    name: "monat",
    placeholder: "Monat"
  },
  expected: "cardExpiryMonth"
},
{
  label: "Card type / brand select",
  site: "checkout.com",
  attrs: {
    tagName: "select",
    name: "cardType",
    id: "card-type",
    placeholder: "Card type"
  },
  expected: "cardType"
},

{
  label: "IBAN input",
  site: "bank.example.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "iban",
    id: "iban",
    placeholder: "IBAN"
  },
  expected: "iban"
},
{
  label: "BIC/SWIFT input",
  site: "bank.example.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "bic",
    id: "bic",
    placeholder: "BIC / SWIFT"
  },
  expected: "bic"
},
{
  label: "Bank account number",
  site: "bank.example.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "account_number",
    id: "account-number",
    placeholder: "Numéro de compte"
  },
  expected: "bankAccount"
},
{
  label: "Routing number US",
  site: "bank.example.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "routing_number",
    id: "routing",
    placeholder: "Routing number"
  },
  expected: "routingNumber"
},
{
  label: "Sort code UK",
  site: "bank.example.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "sort_code",
    id: "sort-code",
    placeholder: "Sort code"
  },
  expected: "routingNumber"
},
{
  label: "Middle name",
  site: "profile.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "middle_name",
    id: "middlename",
    placeholder: "Middle name"
  },
  expected: "middleName"
},
{
  label: "Address line 3",
  site: "profile.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "address3",
    id: "address-3",
    placeholder: "Adresse (3e ligne)"
  },
  expected: "address3"
},
{
  label: "Job title",
  site: "career.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "job_title",
    id: "jobtitle",
    placeholder: "Job title"
  },
  expected: "jobTitle"
},
{
  label: "VAT / TVA",
  site: "company.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "vat_number",
    id: "vat",
    placeholder: "TVA"
  },
  expected: "vat"
},




{
  label: "Search field",
  site: "amazon.com",
  attrs: {
    tagName: "input",
    type: "search",
    name: "field-keywords",
    id: "twotabsearchtextbox",
    placeholder: "Rechercher Amazon.fr"
  },
  expected: "ignore"
},
{
  label: "Search field text type",
  site: "google.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "q",
    id: "search",
    placeholder: "Search"
  },
  expected: "ignore"
},
{
  label: "Newsletter email",
  site: "newsletter.com",
  attrs: {
    tagName: "input",
    type: "email",
    name: "newsletter_email",
    id: "newsletter",
    placeholder: "Votre email",
    labelText: "S'abonner a la newsletter"
  },
  expected: "ignore"
},
{
  label: "Coupon code",
  site: "shop.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "discount_code",
    id: "discount-code",
    placeholder: "Code de reduction"
  },
  expected: "ignore"
},
{
  label: "Product quantity",
  site: "shop.com",
  attrs: {
    tagName: "input",
    type: "number",
    name: "quantity",
    id: "quantity",
    placeholder: ""
  },
  expected: "ignore"
},
{
  label: "Contact email",
  site: "support.example.com",
  attrs: {
    tagName: "input",
    type: "email",
    name: "contact_email",
    id: "contact-email",
    placeholder: "Votre email",
    labelText: "Email de contact"
  },
  expected: "ignore"
},
{
  label: "Chat message",
  site: "intercom.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "message",
    id: "chat-message",
    placeholder: "Write a message..."
  },
  expected: "ignore"
},
{
  label: "Feedback subject",
  site: "feedback.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "subject",
    id: "subject",
    placeholder: "Subject"
  },
  expected: "ignore"
},
{
  label: "OTP code",
  site: "bank.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "otp",
    id: "verification-code",
    placeholder: "Code de verification",
    autocomplete: "one-time-code"
  },
  expected: "ignore"
},
{
  label: "2FA token",
  site: "github.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "otp",
    id: "otp",
    placeholder: "Authentication code"
  },
  expected: "ignore"
},
{
  label: "PIN code",
  site: "phone.com",
  attrs: {
    tagName: "input",
    type: "tel",
    name: "pin",
    id: "pin",
    placeholder: "PIN"
  },
  expected: "ignore"
},
{
  label: "Captcha",
  site: "recaptcha.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "recaptcha_response",
    id: "g-recaptcha-response"
  },
  expected: "ignore"
},
{
  label: "Promo code",
  site: "store.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "promo",
    id: "promo-code",
    placeholder: "Code promo"
  },
  expected: "ignore"
},
{
  label: "Search filter",
  site: "airbnb.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "query",
    id: "search-query",
    placeholder: "Ou voulez-vous aller ?"
  },
  expected: "ignore"
},




{
  label: "Company in address form",
  site: "fedex.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "company",
    id: "company-name",
    autocomplete: "organization",
    placeholder: "Company (optional)"
  },
  expected: "company"
},
{
  label: "Building/Floor (address2)",
  site: "deliveroo.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "addressLine2",
    id: "addressLine2",
    placeholder: "Apt, suite, floor (optional)"
  },
  expected: "address2"
},
{
  label: "State with region label",
  site: "us-site.com",
  attrs: {
    tagName: "select",
    name: "state",
    id: "billing-state",
    autocomplete: "address-level1",
    labelText: "State / Province / Region"
  },
  expected: "state"
},
{
  label: "Full name single field",
  site: "amazon.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "name",
    id: "name",
    autocomplete: "name",
    placeholder: "Full name"
  },
  expected: "fullName"
},
{
  label: "Civility (Mr/Mme)",
  site: "shop.com",
  attrs: {
    tagName: "select",
    name: "civility",
    id: "title",
    autocomplete: "honorific-prefix",
    labelText: "CivilitE"
  },
  expected: "civility"
},
{
  label: "Birth date",
  site: "airline.com",
  attrs: {
    tagName: "input",
    type: "date",
    name: "birth_date",
    id: "birthdate",
    autocomplete: "bday"
  },
  expected: "birthDate"
},
{
  label: "Email in identity form",
  site: "shop.com",
  attrs: {
    tagName: "input",
    type: "email",
    name: "customer_email",
    id: "customer-email",
    autocomplete: "email",
    placeholder: "your@email.com"
  },
  expected: "email"
},
{
  label: "Phone with tel type",
  site: "shop.com",
  attrs: {
    tagName: "input",
    type: "tel",
    name: "phone",
    id: "phone",
    autocomplete: "tel",
    placeholder: "+1 234 567 890"
  },
  expected: "phone"
},
{
  label: "Hidden field (should not trigger)",
  site: "any.com",
  attrs: { tagName: "input", type: "hidden", name: "csrf_token", id: "csrf" },
  expected: "ignore"
},
{
  label: "Newsletter subscribe button text",
  site: "blog.com",
  attrs: {
    tagName: "input",
    type: "email",
    name: "email",
    id: "subscribe-email",
    placeholder: "Votre email",
    labelText: "S'abonner a la newsletter"
  },
  expected: "ignore"
},




{
  label: "FR: Numero de telephone",
  site: "free.fr",
  attrs: {
    tagName: "input",
    type: "tel",
    name: "phone",
    id: "telephone",
    placeholder: "Numero de telephone"
  },
  expected: "phone"
},
{
  label: "FR: Code postal",
  site: "la-redoute.fr",
  attrs: {
    tagName: "input",
    type: "text",
    name: "code_postal",
    id: "codepostal",
    placeholder: "Code postal"
  },
  expected: "zip"
},
{
  label: "FR: Date naissance",
  site: "caisse-epargne.fr",
  attrs: {
    tagName: "input",
    type: "date",
    name: "date_naissance",
    id: "date_naissance",
    labelText: "Date de naissance"
  },
  expected: "birthDate"
},
{
  label: "FR: Societe",
  site: "fedex.fr",
  attrs: {
    tagName: "input",
    type: "text",
    name: "societe",
    id: "societe",
    placeholder: "Societe"
  },
  expected: "company"
},
{
  label: "FR: Complement adresse",
  site: "fedex.fr",
  attrs: {
    tagName: "input",
    type: "text",
    name: "complement",
    id: "complement-adresse",
    placeholder: "Complement d'adresse"
  },
  expected: "address2"
},
{
  label: "FR: Identifiant client",
  site: "bouygues.fr",
  attrs: {
    tagName: "input",
    type: "text",
    name: "identifiant_client",
    id: "identifiantClient",
    placeholder: "Identifiant client"
  },
  expected: "login"
},
{
  label: "FR: Mot de passe",
  site: "bouygues.fr",
  attrs: {
    tagName: "input",
    type: "password",
    name: "mot_de_passe",
    id: "motDePasse",
    autocomplete: "current-password"
  },
  expected: "password"
},




{
  label: "Card num no autocomplete",
  site: "small-shop.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "card_num",
    id: "card-num",
    placeholder: "Card number"
  },
  expected: "cardNumber"
},
{
  label: "Card expiry no autocomplete",
  site: "small-shop.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "card_exp",
    id: "expiry",
    placeholder: "Expiry date"
  },
  expected: "cardExpiry"
},
{
  label: "Card crypto (cvv alternative)",
  site: "small-shop.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "cvc",
    id: "card-cvc",
    placeholder: "CVC"
  },
  expected: "cardCvv"
},
{
  label: "FR: Numero de carte",
  site: "carte-bancaire.fr",
  attrs: {
    tagName: "input",
    type: "text",
    name: "numero_carte",
    id: "card-number",
    placeholder: "Numero de carte"
  },
  expected: "cardNumber"
},
{
  label: "FR: Date validite",
  site: "carte-bancaire.fr",
  attrs: {
    tagName: "input",
    type: "text",
    name: "validite",
    id: "card-expiry",
    placeholder: "MM/AA"
  },
  expected: "cardExpiry"
},
{
  label: "FR: Cryptogramme",
  site: "carte-bancaire.fr",
  attrs: {
    tagName: "input",
    type: "text",
    name: "crypto",
    id: "cryptogramme",
    placeholder: "Cryptogramme"
  },
  expected: "cardCvv"
},
{
  label: "DE: Kreditkartennummer",
  site: "zaland.de",
  attrs: {
    tagName: "input",
    type: "text",
    name: "kreditkarte",
    id: "cc-number",
    placeholder: "Kreditkartennummer"
  },
  expected: "cardNumber"
},




{
  label: "Identifier field (multi-step)",
  site: "apple.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "appleId",
    id: "account_name",
    placeholder: "Apple ID"
  },
  expected: "login"
},
{
  label: "Login field name=signin",
  site: "ebay.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "signin",
    id: "userid",
    placeholder: "Email or username"
  },
  expected: "login"
},
{
  label: "Login ID name=user_login",
  site: "wordpress.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "user_login",
    id: "user_login",
    placeholder: "Username or email"
  },
  expected: "login"
},
{
  label: "Login ID name=log",
  site: "old-wordpress.com",
  attrs: { tagName: "input", type: "text", name: "log", id: "user_login" },
  expected: "login"
},
{
  label: "Login ID name=pwd",
  site: "old-wordpress.com",
  attrs: { tagName: "input", type: "password", name: "pwd", id: "user_pass" },
  expected: "password"
},


{
  label: "French multi-step email (generic name, dialog context)",
  site: "coingecko.com",
  attrs: {
    tagName: "input",
    type: "email",
    name: "",
    id: "",
    autocomplete: "",
    placeholder: "Saisissez votre adresse e-mail"
  },
  expected: "login"
},
{
  label: "French multi-step email (dialog with connectez-vous)",
  site: "coingecko.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "email",
    id: "",
    autocomplete: "",
    placeholder: "Adresse email"
  },
  expected: "login"
},

{
  label: "Amazon multi-step email (ap_email)",
  site: "amazon.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "email",
    id: "ap_email",
    autocomplete: "username",
    placeholder: "Email or mobile phone number"
  },
  expected: "login"
},

{
  label: "Netflix multi-step email",
  site: "netflix.com",
  attrs: {
    tagName: "input",
    type: "email",
    name: "identifier",
    id: "id_email",
    autocomplete: "username",
    placeholder: "Email or phone number"
  },
  expected: "login"
},




{
  label: "Region field",
  site: "canada.ca",
  attrs: {
    tagName: "select",
    name: "region",
    id: "region",
    labelText: "Province / Territory"
  },
  expected: "state"
},
{
  label: "Departement field (FR)",
  site: "fr-site.com",
  attrs: {
    tagName: "select",
    name: "departement",
    id: "departement",
    labelText: "Departement"
  },
  expected: "state"
},
{
  label: "County field (UK)",
  site: "uk-site.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "county",
    id: "county",
    placeholder: "County"
  },
  expected: "state"
},




{
  label: "Civility radio example",
  site: "booking.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "salutation",
    id: "prefix",
    placeholder: "Title"
  },
  expected: "civility"
},
{
  label: "Gender select",
  site: "dating.com",
  attrs: {
    tagName: "select",
    name: "gender",
    id: "gender",
    labelText: "Gender"
  },
  expected: "civility"
},




{
  label: "Organization field",
  site: "business.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "organization",
    id: "org",
    autocomplete: "organization"
  },
  expected: "company"
},
{
  label: "Employer field",
  site: "job.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "employer",
    id: "employer",
    placeholder: "Employer"
  },
  expected: "company"
},
{
  label: "Work for field",
  site: "crunchbase.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "entreprise",
    id: "entreprise",
    placeholder: "Nom de l'entreprise"
  },
  expected: "company"
},




{
  label: "Simple change password: current + new",
  site: "example.com",
  attrs: {
    tagName: "input",
    type: "password",
    name: "current_password",
    id: "current_password",
    placeholder: "Current password"
  },
  expected: "password"
},
{
  label: "Simple change password: new password field",
  site: "example.com",
  attrs: {
    tagName: "input",
    type: "password",
    name: "new_password",
    id: "new_password",
    placeholder: "New password"
  },
  expected: "password"
},
{
  label: "Change with old + new + confirm (3 pw fields)",
  site: "secure-site.com",
  attrs: {
    tagName: "input",
    type: "password",
    name: "old_password",
    id: "old_password",
    placeholder: "Old password"
  },
  expected: "password"
},
{
  label: "Change with old + new + confirm (new field)",
  site: "secure-site.com",
  attrs: {
    tagName: "input",
    type: "password",
    name: "new_password",
    id: "new_password",
    placeholder: "New password"
  },
  expected: "password"
},
{
  label: "Change with old + new + confirm (confirm field)",
  site: "secure-site.com",
  attrs: {
    tagName: "input",
    type: "password",
    name: "confirm_password",
    id: "confirm_password",
    placeholder: "Confirm new password"
  },
  expected: "password"
},
{
  label: "French change password: mot de passe actuel",
  site: "french-site.fr",
  attrs: {
    tagName: "input",
    type: "password",
    name: "current_pwd",
    id: "current_pwd",
    placeholder: "Mot de passe actuel"
  },
  expected: "password"
},
{
  label: "French change password: nouveau mot de passe",
  site: "french-site.fr",
  attrs: {
    tagName: "input",
    type: "password",
    name: "new_pwd",
    id: "new_pwd",
    placeholder: "Nouveau mot de passe"
  },
  expected: "password"
},
{
  label: "French change password: confirmer",
  site: "french-site.fr",
  attrs: {
    tagName: "input",
    type: "password",
    name: "confirm_pwd",
    id: "confirm_pwd",
    placeholder: "Confirmer le mot de passe"
  },
  expected: "password"
},
{
  label: "Autocomplete-based change password: current-password",
  site: "autocomplete-site.com",
  attrs: {
    tagName: "input",
    type: "password",
    name: "password",
    id: "current_pass",
    autocomplete: "current-password"
  },
  expected: "password"
},
{
  label: "Autocomplete-based change password: new-password",
  site: "autocomplete-site.com",
  attrs: {
    tagName: "input",
    type: "password",
    name: "password",
    id: "new_pass",
    autocomplete: "new-password"
  },
  expected: "password"
},
{
  label: "Minimal change password: old_password ID",
  site: "minimal-site.com",
  attrs: {
    tagName: "input",
    type: "password",
    name: "password",
    id: "old_password"
  },
  expected: "password"
},
{
  label: "Minimal change password: new_password ID",
  site: "minimal-site.com",
  attrs: {
    tagName: "input",
    type: "password",
    name: "password",
    id: "new_password"
  },
  expected: "password"
},



{
  label: "X/Twitter login: username_or_email",
  site: "twitter.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "username_or_email",
    autocomplete: "username",
    labelText: "E-mail ou nom d'utilisateur"
  },
  expected: "login"
},
{
  label: "Instagram login: username",
  site: "instagram.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "username",
    labelText: "Numero de telephone, nom d'utilisateur ou e-mail"
  },
  expected: "login"
},
{
  label: "Impots password recovery: birth date field",
  site: "impots.gouv.fr",
  attrs: {
    tagName: "input",
    type: "text",
    name: "LostPassword_jourNaissance_tmp",
    autocomplete: "bday-day",
    labelText: "Jour Exemple : 15"
  },
  expected: "ignore"
},
{
  label: "Impots captcha field",
  site: "impots.gouv.fr",
  attrs: {
    tagName: "input",
    type: "text",
    name: "LostPassword_captchaText_tmp",
    labelText: "Recopier les caracteres"
  },
  expected: "captcha"
},
{
  label: "eBay signup: honeypot suggestion",
  site: "signup.ebay.com",
  attrs: {
    tagName: "input",
    type: "text",
    name: "suggestion"
  },
  expected: "ignore"
},
{
  label: "Google search bar (false positive)",
  site: "google.com",
  attrs: {
    tagName: "input",
    type: "search",
    name: "q",
    labelText: "Rechercher"
  },
  expected: "search"
},
{
  label: "Wikipedia signup: username wpName",
  site: "wikipedia.org",
  attrs: {
    tagName: "input",
    type: "text",
    name: "wpName",
    labelText: "Nom d'utilisateur"
  },
  expected: "login"
},
{
  label: "Wikipedia signup: email wpEmail",
  site: "wikipedia.org",
  attrs: {
    tagName: "input",
    type: "email",
    name: "wpEmail",
    labelText: "Adresse e-mail"
  },
  expected: "email"
},
{
  label: "Proton signup: search field (skip)",
  site: "proton.me",
  attrs: {
    tagName: "input",
    type: "search",
    name: "search"
  },
  expected: "search"
},
{
  label: "Service Public login: email",
  site: "service-public.fr",
  attrs: {
    tagName: "input",
    type: "email",
    name: "login",
    autocomplete: "email",
    labelText: "Adresse e-mail"
  },
  expected: "email"
},
{
  label: "Service Public login: password",
  site: "service-public.fr",
  attrs: {
    tagName: "input",
    type: "password",
    name: "password",
    autocomplete: "current-password",
    labelText: "Mot de passe"
  },
  expected: "password"
},
{
  label: "LinkedIn login: password with autocomplete",
  site: "linkedin.com",
  attrs: {
    tagName: "input",
    type: "password",
    name: "session_password",
    autocomplete: "current-password",
    labelText: "Mot de passe"
  },
  expected: "password"
}];




export const IDENTITY_CATEGORIES = new Set([
"firstName",
"lastName",
"middleName",
"fullName",
"email",
"phone",
"address",
"address2",
"address3",
"zip",
"city",
"state",
"country",
"company",
"title",
"gender",
"jobTitle",
"department",
"bankAccount",
"routingNumber",
"iban",
"bic",
"vat",
"occupation",
"birthDate",
"civility"]
);

export const CARD_CATEGORIES = new Set([
"cardNumber",
"cardExpiry",
"cardExpiryMonth",
"cardExpiryYear",
"cardCvv",
"cardHolder",
"cardType"]
);

export const LOGIN_CATEGORIES = new Set(["login", "password"]);












export interface ValidationReport {

  accuracy: number;

  total: number;

  passed: number;

  failed: number;

  categories: Record<string, {total: number;passed: number;failed: number;}>;

  failures: Array<{
    sample: FieldSample;
    expected: string;
    got: string | null;

    detectors: {
      isSearchOrFilter: boolean;
      isLoginField: boolean;
      cardType: string | null;
      identityType: string | null;
    };
  }>;
}





function createMockElement(attrs: FieldSample["attrs"]): HTMLElement {
  const el = document.createElement(attrs.tagName);


  if (attrs.type) {
    (el as HTMLInputElement).type = attrs.type;
  }
  if (attrs.name) el.setAttribute("name", attrs.name);
  if (attrs.id) el.id = attrs.id;
  if (attrs.autocomplete) el.setAttribute("autocomplete", attrs.autocomplete);
  if (attrs.placeholder) el.setAttribute("placeholder", attrs.placeholder);
  if (attrs.ariaLabel) el.setAttribute("aria-label", attrs.ariaLabel);


  el.style.cssText =
  "width:100px;height:20px;display:block;visibility:visible;opacity:1;position:absolute;";


  if (attrs.autocomplete === "cc-number") {
    try {
      (el as HTMLInputElement).maxLength = 16;
    } catch {}
  }
  if (attrs.autocomplete === "cc-number") {
    try {
      (el as HTMLInputElement).inputMode = "numeric";
    } catch {}
  }

  return el;
}




function mapCardType(type: string | null): string | null {
  if (!type) return null;
  switch (type) {
    case "number":
      return "cardNumber";
    case "expiry":
      return "cardExpiry";
    case "expiryMonth":
      return "cardExpiryMonth";
    case "expiryYear":
      return "cardExpiryYear";
    case "cvv":
      return "cardCvv";
    case "holder":
      return "cardHolder";
    case "type":
      return "cardType";
    default:
      return null;
  }
}




function classifySample(el: HTMLElement): {
  classification: string | null;
  detectors: {
    isSearchOrFilter: boolean;
    isLoginField: boolean;
    cardType: string | null;
    identityType: string | null;
  };
} {
  const inp = el instanceof HTMLInputElement ? el : null;

  const isSearchOrFilter = inp ? isLikelySearchOrFilterInput(inp) : false;
  const isLogin = inp ? isLoginField(inp) : false;
  const cardType = detectCardField(el as HTMLInputElement & HTMLSelectElement);
  const identityType = detectIdentityField(
    el as HTMLInputElement & HTMLSelectElement
  );

  const detectors = {
    isSearchOrFilter,
    isLoginField: isLogin,
    cardType: mapCardType(cardType),
    identityType
  };



  if (isSearchOrFilter) return { classification: "ignore", detectors };


  if (el instanceof HTMLInputElement && el.type === "password") {
    return { classification: "password", detectors };
  }


  if (cardType) {
    return { classification: mapCardType(cardType), detectors };
  }


  if (isLogin) {
    return { classification: "login", detectors };
  }


  if (identityType) {
    return { classification: identityType, detectors };
  }


  return { classification: null, detectors };
}




let _vkValidatorContainer: HTMLElement | null = null;
function ensureContainer(): HTMLElement {
  if (!_vkValidatorContainer) {
    _vkValidatorContainer = document.createElement("div");
    _vkValidatorContainer.id = "vk-validator-container";
    _vkValidatorContainer.style.cssText =
    "position:fixed;left:-9999px;top:-9999px;width:1px;height:1px;overflow:hidden;";
    document.body.appendChild(_vkValidatorContainer);
  }
  return _vkValidatorContainer;
}

function cleanupContainer(): void {
  if (_vkValidatorContainer) {
    _vkValidatorContainer.remove();
    _vkValidatorContainer = null;
  }
}




function attachLabel(el: HTMLElement, labelText: string | undefined): void {
  if (!labelText) return;
  const id = el.id;
  if (id) {
    const label = document.createElement("label");
    label.setAttribute("for", id);
    label.textContent = labelText;
    el.parentElement?.appendChild(label);
    return;
  }

  const label = document.createElement("label");
  label.textContent = labelText;
  label.style.cssText = "display:block;";
  el.parentElement?.insertBefore(label, el);
}

export function validateScoring(): ValidationReport {
  const container = ensureContainer();
  const failures: ValidationReport["failures"] = [];
  let passed = 0;
  let failed = 0;
  const total = TRAINING_DATASET.length;

  const categories: Record<
    string,
    {total: number;passed: number;failed: number;}> =
  {};

  for (const sample of TRAINING_DATASET) {

    if (!categories[sample.expected]) {
      categories[sample.expected] = { total: 0, passed: 0, failed: 0 };
    }
    categories[sample.expected].total++;


    const el = createMockElement(sample.attrs);
    container.appendChild(el);


    if (sample.attrs.labelText) {
      attachLabel(el, sample.attrs.labelText);
    }
    if (sample.attrs.labelTopText) {
      const topLabel = document.createElement("label");
      topLabel.textContent = sample.attrs.labelTopText;
      topLabel.style.cssText = "display:block;";
      container.insertBefore(topLabel, el);
    }


    const result = classifySample(el);
    const got = result.classification;



    const isPass = got === sample.expected;

    if (isPass) {
      passed++;
      categories[sample.expected].passed++;
    } else {
      failed++;
      categories[sample.expected].failed++;
      failures.push({
        sample,
        expected: sample.expected,
        got,
        detectors: result.detectors
      });
    }


    while (container.firstChild) {
      container.removeChild(container.firstChild);
    }
  }

  return {
    accuracy: total > 0 ? passed / total : 0,
    total,
    passed,
    failed,
    categories,
    failures
  };
}