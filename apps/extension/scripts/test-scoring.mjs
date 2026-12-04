#!/usr/bin/env node










const SCORE_AUTOCOMPLETE = 60;
const SCORE_NAME_ID_EXACT = 50;
const SCORE_NAME_ID_PARTIAL = 25;
const SCORE_PLACEHOLDER_ARIA = 15;
const SCORE_LABEL = 8;
const MATCH_THRESHOLD = 15;


const FIELD_HINTS = {
  email: ["email", "e-mail", "courriel", "mail", "e_mail", "email-address"],
  firstName: ["first", "prénom", "prenom", "given", "fname", "firstname",
  "first_name", "first-name", "f-name", "given-name", "first-n"],
  middleName: ["middle", "m-name", "middle-name", "additional-name", "middle-initial",
  "middle-n", "middle-i", "middlename"],
  lastName: ["last", "nom", "nom de famille", "family", "surname",
  "lname", "lastname", "last_name", "last-name", "l-name", "s-name",
  "family-name", "family-n", "last-n", "nom_famille", "familyname"],
  fullName: ["full name", "nom complet", "nom et prénom", "your name", "fullname", "full_name",
  "full-name", "your-name", "displayname", "display_name", "display-name", "name"],
  phone: ["phone", "téléphone", "telephone", "tel", "mobile", "cell", "gsm", "portable",
  "num_mobile", "cellphone", "mobile-phone", "phone-number"],
  address2: ["address2", "address_2", "address-2", "address-line2", "address-line-2",
  "addressline2", "addr-2", "street-2", "line2", "addr2", "complement", "complément",
  "apt", "suite", "unit", "building"],
  address3: ["address3", "address_3", "address-3", "address-line3", "address-line-3",
  "addressline3", "addr-3", "street-3", "line3", "addr3"],
  address: ["address", "adresse", "street", "rue", "line1", "addr", "address1", "address_1",
  "street_address", "streetaddress", "street-address", "domicile", "voie",
  "addr1", "address-line1", "address-1", "address-line-1", "addr-1", "street-1",
  "mailing-addr", "billing-addr"],
  zip: ["zip", "postal", "code postal", "postcode", "cp", "codepostal", "code_postal",
  "zipcode", "zip_code", "zip-code", "postalcode", "postal_code", "postal-code",
  "post-code", "address-zip"],
  city: ["city", "ville", "town", "commune", "locality", "localité", "localite",
  "municipality", "loc_ville", "address-level-2", "address-city", "address-town"],
  state: ["state", "province", "region", "région", "département", "county", "departement",
  "district", "canton", "address-level-1", "address-state"],
  country: ["country", "pays", "country_code", "countrycode",
  "country-code", "country-name", "address-country"],
  company: ["company", "entreprise", "société", "societe", "organization", "organisation",
  "organization-name", "company-name", "org", "employer", "employeur"],
  login: ["login", "username", "user_name", "user-name", "userid", "identifiant",
  "pseudo", "log-on", "logon"]
};


const AC_MAP = {
  "given-name": "firstName", "shipping given-name": "firstName",
  "family-name": "lastName", "shipping family-name": "lastName",
  "additional-name": "middleName",
  "name": "fullName",
  "email": "email",
  "tel": "phone", "tel-national": "phone",
  "street-address": "address",
  "address-line1": "address", "shipping address-line1": "address",
  "address-line2": "address2", "shipping address-line2": "address2",
  "postal-code": "zip", "shipping postal-code": "zip",
  "address-level2": "city", "shipping address-level2": "city",
  "address-level1": "state",
  "country": "country", "country-name": "country",
  "organization": "company",
  "username": "login",
  "current-password": "password", "new-password": "password",
  "bday": "birthDate", "bday-day": "birthDate", "bday-month": "birthDate", "bday-year": "birthDate",
  "cc-number": "cardNumber",
  "cc-exp": "cardExpiry",
  "cc-csc": "cardCvv",
  "cc-name": "cardHolder"
};



const CATEGORY_ORDER = [
"login",
"email", "firstName", "middleName", "lastName", "fullName", "phone",
"address2", "address3", "address",
"zip", "city", "state", "country", "company"];



const ADDRESS_EXCLUDE = ["address2", "address_2", "address-2", "addressline2", "line2", "addr2", "addr-2", "street-2",
"address3", "address_3", "address-3", "addressline3", "line3", "addr3", "addr-3", "street-3",
"email", "e-mail"];

function scoreField(attrs) {
  const ac = (attrs.autocomplete || "").toLowerCase().trim();
  const name = (attrs.name || "").toLowerCase();
  const id = (attrs.id || "").toLowerCase();
  const ph = (attrs.placeholder || "").toLowerCase();
  const aria = (attrs.ariaLabel || "").toLowerCase();
  const label = (attrs.labelText || "").toLowerCase();


  if (name === "alias" || id === "alias") return { topCategory: "alias", topScore: 100, all: {} };


  if (attrs.type === "search" || /search|query|filter|discount|coupon|quantity|newsletter|captcha/i.test(name + " " + id)) {
    return { topCategory: "ignore", topScore: 100, all: {} };
  }


  const honeypotLabel = (attrs.labelText || "").toLowerCase();
  if (/ignore this field|if you are human|honeypot|bot.?trap/i.test(honeypotLabel)) {
    return { topCategory: "ignore", topScore: 100, all: {} };
  }


  if (attrs.type === "password") {
    return { topCategory: "password", topScore: SCORE_NAME_ID_EXACT, all: { password: SCORE_NAME_ID_EXACT } };
  }


  if (ac && AC_MAP[ac]) {
    return { topCategory: AC_MAP[ac], topScore: SCORE_AUTOCOMPLETE, all: { [AC_MAP[ac]]: SCORE_AUTOCOMPLETE } };
  }


  const nameId = `${name} ${id}`;
  for (const category of CATEGORY_ORDER) {
    const hints = FIELD_HINTS[category];
    if (!hints) continue;
    let score = 0;

    for (const h of hints) {
      if (name === h || id === h) {score = Math.max(score, SCORE_NAME_ID_EXACT);break;}
      if (name.includes(h) || id.includes(h)) score = Math.max(score, SCORE_NAME_ID_PARTIAL);
      if (ph.includes(h) || aria.includes(h)) score = Math.max(score, SCORE_PLACEHOLDER_ARIA);
      const isAlias = /nom de (cette |l')?adress|alias|nickname|étiquette/i.test(label);
      if (!isAlias && label.includes(h)) score = Math.max(score, SCORE_LABEL);
    }


    if (category === "address" && score >= MATCH_THRESHOLD) {
      const excluded = ADDRESS_EXCLUDE.some((ex) => name.includes(ex) || id.includes(ex));
      if (excluded) {score = 0;}
    }

    if (score >= MATCH_THRESHOLD) {
      return { topCategory: category, topScore: score, all: { [category]: score } };
    }
  }

  return { topCategory: null, topScore: 0, all: {} };
}


const DATASET = [

{ label: "Standard username", attrs: { type: "text", name: "login", id: "login_field", autocomplete: "username" }, expected: "login" },
{ label: "Email login", attrs: { type: "email", name: "identifier", id: "identifierId", autocomplete: "username" }, expected: "login" },
{ label: "French login", attrs: { type: "text", name: "identifiant", id: "identifiant" }, expected: "login" },
{ label: "Standard password", attrs: { type: "password", name: "password", autocomplete: "current-password" }, expected: "password" },

{ label: "PS: Alias (IGNORE)", attrs: { type: "text", name: "alias", id: "alias", labelText: "Nom de cette adresse" }, expected: "alias" },
{ label: "PS: Last name", attrs: { type: "text", name: "lastname", id: "lastname", labelText: "Nom" }, expected: "lastName" },
{ label: "PS: First name", attrs: { type: "text", name: "firstname", id: "firstname", labelText: "Prénom" }, expected: "firstName" },
{ label: "PS: Address 1", attrs: { type: "text", name: "address1", id: "address1", labelText: "Adresse" }, expected: "address" },
{ label: "PS: Address 2", attrs: { type: "text", name: "address2", id: "address2" }, expected: "address2" },
{ label: "PS: Postcode", attrs: { type: "text", name: "postcode", id: "postcode", labelText: "Code Postal" }, expected: "zip" },
{ label: "PS: City (select)", attrs: { tagName: "select", name: "city", id: "city", labelText: "Ville" }, expected: "city" },
{ label: "PS: Country", attrs: { tagName: "select", name: "id_country", id: "id_country", labelText: "Pays" }, expected: "country" },
{ label: "PS: Phone", attrs: { type: "tel", name: "phone_mobile", id: "phone_mobile", labelText: "Téléphone" }, expected: "phone" },

{ label: "WC: First name", attrs: { type: "text", name: "billing_first_name", autocomplete: "given-name" }, expected: "firstName" },
{ label: "WC: Last name", attrs: { type: "text", name: "billing_last_name", autocomplete: "family-name" }, expected: "lastName" },
{ label: "WC: Address", attrs: { type: "text", name: "billing_address_1", autocomplete: "address-line1" }, expected: "address" },
{ label: "WC: Address 2", attrs: { type: "text", name: "billing_address_2", autocomplete: "address-line2" }, expected: "address2" },
{ label: "WC: City", attrs: { type: "text", name: "billing_city", autocomplete: "address-level2" }, expected: "city" },
{ label: "WC: Postcode", attrs: { type: "text", name: "billing_postcode", autocomplete: "postal-code" }, expected: "zip" },
{ label: "WC: Phone", attrs: { type: "tel", name: "billing_phone", autocomplete: "tel" }, expected: "phone" },
{ label: "WC: Email", attrs: { type: "email", name: "billing_email", autocomplete: "email" }, expected: "email" },
{ label: "WC: Country", attrs: { tagName: "select", name: "billing_country", autocomplete: "country" }, expected: "country" },
{ label: "WC: State", attrs: { tagName: "select", name: "billing_state", autocomplete: "address-level1" }, expected: "state" },

{ label: "Shopify: First name", attrs: { type: "text", name: "checkout[shipping_address][first_name]", autocomplete: "shipping given-name", placeholder: "First name" }, expected: "firstName" },
{ label: "Shopify: Last name", attrs: { type: "text", name: "checkout[shipping_address][last_name]", autocomplete: "shipping family-name", placeholder: "Last name" }, expected: "lastName" },
{ label: "Shopify: Address", attrs: { type: "text", name: "checkout[shipping_address][address1]", autocomplete: "shipping address-line1" }, expected: "address" },
{ label: "Shopify: City", attrs: { type: "text", name: "checkout[shipping_address][city]", autocomplete: "shipping address-level2" }, expected: "city" },
{ label: "Shopify: ZIP", attrs: { type: "text", name: "checkout[shipping_address][zip]", autocomplete: "shipping postal-code" }, expected: "zip" },

{ label: "FR: Prénom", attrs: { type: "text", name: "prenom", id: "prenom", labelText: "Prénom" }, expected: "firstName" },
{ label: "FR: Nom", attrs: { type: "text", name: "nom", id: "nom", labelText: "Nom" }, expected: "lastName" },
{ label: "FR: Adresse", attrs: { type: "text", name: "adresse", id: "adresse", labelText: "Adresse" }, expected: "address" },
{ label: "FR: Code postal", attrs: { type: "text", name: "code_postal", id: "code_postal", labelText: "Code postal" }, expected: "zip" },
{ label: "FR: Ville", attrs: { type: "text", name: "ville", id: "ville", labelText: "Ville" }, expected: "city" },
{ label: "FR: Téléphone", attrs: { type: "tel", name: "telephone", id: "telephone", labelText: "Téléphone" }, expected: "phone" },

{ label: "Card number", attrs: { type: "text", name: "cardnumber", autocomplete: "cc-number" }, expected: "cardNumber" },
{ label: "Card expiry", attrs: { type: "text", name: "cc-exp", autocomplete: "cc-exp" }, expected: "cardExpiry" },
{ label: "Card CVC", attrs: { type: "text", name: "cvc", autocomplete: "cc-csc" }, expected: "cardCvv" },
{ label: "Card name", attrs: { type: "text", name: "ccname", autocomplete: "cc-name" }, expected: "cardHolder" },

{ label: "Search field", attrs: { type: "search", name: "field-keywords" }, expected: "ignore" },
{ label: "Newsletter", attrs: { type: "email", name: "newsletter_email", labelText: "Newsletter" }, expected: "ignore" },
{ label: "Coupon", attrs: { type: "text", name: "discount_code" }, expected: "ignore" },
{ label: "Quantity", attrs: { type: "number", name: "quantity" }, expected: "ignore" },

{ label: "Company", attrs: { type: "text", name: "company", autocomplete: "organization" }, expected: "company" },
{ label: "Address2 apt", attrs: { type: "text", name: "addressLine2", placeholder: "Apt, suite, floor" }, expected: "address2" },
{ label: "State select", attrs: { tagName: "select", name: "state", autocomplete: "address-level1", labelText: "State / Province / Region" }, expected: "state" },


{ label: "Impôts: login (numéro fiscal)", attrs: { type: "text", name: "spi_tmp", id: "spi_tmp", autocomplete: "username" }, expected: "login" },
{ label: "Impôts: password", attrs: { type: "password", name: "pwd_tmp", id: "pwd_tmp", autocomplete: "current-password" }, expected: "password" },
{ label: "Impôts: birthDate", attrs: { type: "date", name: "birthDate", id: "birthDateInput", autocomplete: "bday" }, expected: "birthDate" },
{ label: "Impôts: email", attrs: { type: "email", name: "LostSpi_email_tmp", id: "LostSpi_email_tmp" }, expected: "email" },


{ label: "SP: email login", attrs: { type: "email", name: "username", id: "username", autocomplete: "email" }, expected: "email" },

{ label: "SP: password (login-detect)", attrs: { type: "password", name: "password", id: "password" }, expected: "password" },
{ label: "SP: captcha (IGNORE)", attrs: { type: "text", name: "captchaCode", id: "captchaFormulaireExtInput" }, expected: "ignore" },


{ label: "GitHub: email", attrs: { type: "email", name: "user[email]", id: "email", placeholder: "Email" }, expected: "email" },
{ label: "GitHub: password (login-detect)", attrs: { type: "password", name: "user[password]", id: "password", placeholder: "Password" }, expected: "password" },
{ label: "GitHub: username (login-detect)", attrs: { type: "text", name: "user[login]", id: "login", placeholder: "Username" }, expected: "login" },
{ label: "GitHub: search filter (IGNORE)", attrs: { type: "search", name: "filter", id: "country-dropdown-panel-filter" }, expected: "ignore" },


{ label: "GitLab: firstname", attrs: { type: "text", name: "new_user[first_name]", id: "new_user_first_name", labelText: "Prénom" }, expected: "firstName" },
{ label: "GitLab: lastname", attrs: { type: "text", name: "new_user[last_name]", id: "new_user_last_name", labelText: "Nom" }, expected: "lastName" },
{ label: "GitLab: username", attrs: { type: "text", name: "new_user[username]", id: "new_user_username", labelText: "Nom d'utilisateur" }, expected: "login" },
{ label: "GitLab: email", attrs: { type: "email", name: "new_user[email]", id: "new_user_email", labelText: "Courriel" }, expected: "email" },
{ label: "GitLab: honeypot (IGNORE)", attrs: { type: "text", name: "firstname", id: "firstname", labelText: "If you are human, please ignore this field." }, expected: "ignore" },


{ label: "Target: search (IGNORE)", attrs: { type: "search", name: "searchTerm", id: "search", placeholder: "What can we help you find?" }, expected: "ignore" },
{ label: "Target: email", attrs: { type: "email", name: "email-address", id: "email-address", labelText: "Email address" }, expected: "email" }];



console.log("╔══════════════════════════════════════════════════════════╗");
console.log("║  VaultKeepR — Scoring Validation Runner                 ║");
console.log("╚══════════════════════════════════════════════════════════╝\n");

let passed = 0;
let failed = 0;
const failures = [];

for (const sample of DATASET) {
  const result = scoreField(sample.attrs);
  const detected = result.topCategory || "undetected";
  const ok = detected === sample.expected;

  if (ok) {
    passed++;
  } else {
    failed++;
    failures.push({ ...sample, detected, score: result.topScore });
  }
}

const total = passed + failed;
const accuracy = (passed / total * 100).toFixed(1);

console.log(`Results: ${passed}/${total} passed (${accuracy}% accuracy)\n`);

if (failures.length > 0) {
  console.log("❌ FAILURES:");
  console.log("─".repeat(70));
  for (const f of failures) {
    console.log(`  ${f.label}`);
    console.log(`    Expected: ${f.expected} | Got: ${f.detected} (score: ${f.score})`);
    console.log(`    name="${f.attrs.name}" id="${f.attrs.id || ""}" ac="${f.attrs.autocomplete || ""}"`);
    console.log();
  }
} else {
  console.log("✅ All tests passed!");
}


console.log("\n📊 Score Weight Summary:");
console.log(`  AUTOCOMPLETE:     ${SCORE_AUTOCOMPLETE} pts`);
console.log(`  NAME/ID EXACT:    ${SCORE_NAME_ID_EXACT} pts`);
console.log(`  NAME/ID PARTIAL:  ${SCORE_NAME_ID_PARTIAL} pts`);
console.log(`  PLACEHOLDER/ARIA: ${SCORE_PLACEHOLDER_ARIA} pts`);
console.log(`  LABEL TEXT:       ${SCORE_LABEL} pts`);
console.log(`  THRESHOLD:        ${MATCH_THRESHOLD} pts`);