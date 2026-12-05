





import { isTrulyVisible, getAssociatedLabelText } from "./login-detect";
import { querySelectorAllDeep, getAutofillGroupKey } from "./dom-query";
import { getAutocompleteTokens } from "./autofill/field-qualifiers";
import { isAutofillEligible } from "./v3/detection/honeypot";
import { getWebsiteFieldType } from "./v3/detection/website-rules";
export { parseAutocompleteTokens } from "./autofill/field-qualifiers";

export type IdentityFieldType =
"firstName" |
"lastName" |
"fullName" |
"email" |
"phone" |
"address" |
"address2" |
"address3" |
"city" |
"zip" |
"state" |
"country" |
"company" |
"birthDate" |
"civility" |
"title" |
"gender" |
"middleName" |
"jobTitle" |
"department" |
"bankAccount" |
"routingNumber" |
"iban" |
"bic" |
"vat" |
"occupation" |
null;


const AUTOCOMPLETE_MAP: Record<string, IdentityFieldType> = {
  "given-name": "firstName",
  "first-name": "firstName",
  "additional-name": "middleName",
  "family-name": "lastName",
  "last-name": "lastName",
  name: "fullName",
  nickname: "fullName",
  email: "email",
  tel: "phone",
  "tel-national": "phone",
  "street-address": "address",
  "address-line1": "address",
  "address-line2": "address2",
  "address-line3": "address3",
  "postal-code": "zip",
  "address-level2": "city",
  "address-level1": "state",
  "country-name": "country",
  country: "country",
  organization: "company",
  "organization-title": "jobTitle",
  bday: "birthDate",
  "bday-day": "birthDate",
  "bday-month": "birthDate",
  "bday-year": "birthDate",
  "honorific-prefix": "title",
  "honorific-suffix": "title",
  sex: "gender",
  iban: "iban",
  bic: "bic",
  swift: "bic",
  "bank-account": "bankAccount",
  "routing-number": "routingNumber"
};

















const FIELD_HINTS: Record<string, string[]> = {
  firstName: [
  "first.?name", "prénom", "prenom", "given.?name", "fname",

  "nombre",

  "vorname",

  "\\bnome\\b",

  "primeiro.?nome",

  "voornaam"],

  lastName: [
  "last.?name", "nom[ _]de[ _]famille", "family.?name", "surname", "lname",

  "apellido",

  "nachname",

  "cognome",

  "sobrenome", "sobre.?nome",

  "achternaam"],

  fullName: [
  "full.?name", "nom complet", "your.?name", "nom et prénom",

  "nombre.?completo",

  "vollst.?ndiger.?name", "vollstaendiger.?name",

  "nome.?completo",

  "nome.?completo",

  "volledige.?naam"],

  email: ["email", "e-mail", "courriel", "mail",

  "correo", "corr.?el.?ctronico"],




  phone: [
  "phone", "téléphone", "telephone", "tel(?!l)", "mobile", "cell", "portable",

  "tel.?fono", "teléfono", "celular", "m.?vil",

  "telefon", "handy",

  "telefono", "cellulare",

  "telefone", "celular",

  "telefoon", "mobiel"],

  address: ["address", "adresse", "street", "rue", "line1", "addr(?!ess)",

  "direcci.?n", "dirección", "calle",

  "stra.?e", "strasse",

  "indirizzo", "via(?!tion)",

  "endere.?o", "endereço",

  "straat"],

  city: ["city", "ville", "town", "commune", "locality",

  "ciudad", "pueblo",

  "stadt",

  "citt.?",

  "cidade",

  "stad(?!i)"],

  zip: ["zip", "postal", "code.?postal", "postcode", "cp",

  "c.?digo.?postal", "código.?postal", "cp(?!t)",

  "postleitzahl", "plz",

  "cap(?!a)",

  "c.?digo.?postal",

  "postcode"],

  state: ["state", "province", "region", "région", "département", "county",

  "estado", "provincia", "regi.?n", "región",

  "bundesland", "region(?!al)",

  "provincia", "regione",

  "estado", "prov.?ncia", "província",

  "provincie"],

  country: ["country", "pays",

  "pa.?s", "país",

  "land(?!s)",

  "paese",

  "pa.?s",

  "land(?!s)"],

  company: [
  "company", "entreprise", "société", "societe", "organization", "organisation",

  "empresa", "compa.?a", "compañía",

  "firma", "gesellschaft", "unternehmen",

  "azienda", "societ.?", "ditta",

  "empresa", "companhia",

  "bedrijf", "onderneming"],

  birthDate: ["birth", "naissance", "dob", "birthday", "date.?de.?naissance",

  "fecha.?de.?nacimiento", "nacimiento",

  "geburtstag", "geburtsdatum",

  "data.?di.?nascita", "nascita",

  "data.?de.?nascimento", "nascimento",

  "geboortedatum", "geboorte"],

  civility: ["civility", "civilité", "gender", "sex", "titre", "salut",

  "g.?nero", "género", "sexo", "tratamiento",

  "anrede", "geschlecht",

  "titolo", "sesso",

  "t.?tulo", "título", "sexo", "g.?nero", "gênero",

  "aanheer", "geslacht"],

  middleName: [
  "middle.?name", "middle.?initial", "deuxième.?prénom", "zweiter.?vorname",
  "segundo.?nombre", "secondo.?nome", "tussenvoegsel"],

  jobTitle: [
  "job.?title", "title.?job", "position", "profession", "fonction", "poste",
  "beruf", "profesi.n", "beroep", "functie"],

  department: [
  "department", "departement", "service", "division", "abteilung",
  "departamento", "dipartimento"],

  bankAccount: [
  "bank.?account", "account.?number", "compte.?bancaire",
  "rib", "bankkonto", "conta.?banc.ria", "cuenta.?bancaria",
  "numero.?conto", "bankrekening", "cuenta.?bancaria", "conta.?bancaria",
  "bankkonto", "bankrekening", "rekening", "cuenta de banco", "conto bancario"],

  iban: [
  "iban", "iban.?number", "iban.?code", "code.?iban"],

  bic: [
  "bic", "swift", "swift.?code", "swift.?bic", "bic.?code",
  "bank.?identifier.?code", "code.?bic", "bancaire.?bic", "bic.?swift"],

  routingNumber: [
  "routing.?number", "routing.?transit", "aba.?number", "aba.?routing",
  "sort.?code", "sortcode", "bank.?code", "blz", "bankleitzahl",
  "codice.?abi", "codice.?abi.?cab", "routing.?transit.?number"],

  vat: [
  "vat", "tva", "tva.?number", "vat.?number", "tax.?id", "tax.?number",
  "steuer.?id", "nif", "nif.?number", "cif"],

  occupation: [
  "occupation", "profession", "job", "employment", "profession",
  "beruf", "ocupaci.n", "professione", "beroep"]

};

function getFieldContext(el: HTMLInputElement | HTMLSelectElement): string {
  const name = (el.name || "").toLowerCase();
  const id = (el.id || "").toLowerCase();
  const ph = (
  el instanceof HTMLInputElement ? el.placeholder || "" : "").
  toLowerCase();
  const label = getAssociatedLabelText(el as HTMLInputElement).toLowerCase();
  const ariaLabel = (el.getAttribute("aria-label") || "").toLowerCase();
  return `${name} ${id} ${ph} ${label} ${ariaLabel}`;
}





export function detectIdentityField(
el: HTMLInputElement | HTMLSelectElement)
: IdentityFieldType {
  if (!el || !isAutofillEligible(el)) return null;
  const siteType = getWebsiteFieldType(el);
  if (siteType && siteType !== "IDENTITY" && siteType !== "EMAIL") return null;
  if (siteType === "EMAIL") return "email";

  const tag = el.tagName.toLowerCase();
  if (tag === "input") {
    const type = ((el as HTMLInputElement).type || "").toLowerCase();

    if (
    [
    "password",
    "hidden",
    "submit",
    "button",
    "checkbox",
    "radio",
    "file",
    "image"].
    includes(type))

    return null;
  }





  const acTokens = getAutocompleteTokens(el);
  for (const token of acTokens) {
    if (AUTOCOMPLETE_MAP[token]) return AUTOCOMPLETE_MAP[token];
  }


  const context = getFieldContext(el);
  for (const [fieldType, hints] of Object.entries(FIELD_HINTS)) {
    for (const hint of hints) {
      if (new RegExp(hint, "i").test(context))
      return fieldType as IdentityFieldType;
    }
  }

  return null;
}




export function isIdentityFormField(
el: HTMLInputElement | HTMLSelectElement)
: boolean {
  return detectIdentityField(el) !== null;
}





export function getIdentityGroupKey(el: HTMLElement): string {
  return getAutofillGroupKey(el);
}





export function hasIdentityGroup(anchor: HTMLElement, shouldAbort?: () => boolean): boolean {
  const groupKey = getIdentityGroupKey(anchor);
  const inputs = querySelectorAllDeep<HTMLInputElement | HTMLSelectElement>(
    "input, select",
    document,
    shouldAbort
  );
  let count = 0;
  for (const el of inputs) {
    if (shouldAbort?.()) return false;
    if (!isTrulyVisible(el)) continue;
    if (getIdentityGroupKey(el) !== groupKey) continue;
    if (detectIdentityField(el)) count++;
  }
  return count >= 3;
}





export function hasIdentityForm(shouldAbort?: () => boolean): boolean {
  const inputs = querySelectorAllDeep<HTMLInputElement | HTMLSelectElement>(
    "input, select",
    document,
    shouldAbort
  );
  let count = 0;
  let hasPassword = false;

  for (const el of inputs) {
    if (shouldAbort?.()) return false;
    if (!isTrulyVisible(el)) continue;
    if (
    el.tagName === "INPUT" &&
    (el as HTMLInputElement).type === "password")
    {
      hasPassword = true;
      continue;
    }
    if (detectIdentityField(el)) count++;
  }


  if (hasPassword && count <= 2) return false;

  return count >= 3;
}




export function countIdentityFields(): number {
  const inputs = querySelectorAllDeep<HTMLInputElement | HTMLSelectElement>(
    "input, select"
  );
  let count = 0;
  for (const el of inputs) {
    if (isTrulyVisible(el) && detectIdentityField(el)) count++;
  }
  return count;
}