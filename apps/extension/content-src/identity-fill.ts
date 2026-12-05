





import { getTextFromNode } from "./utils";
import { getAssociatedLabelText, getLabelTopText, getLabelLeftText, isTrulyVisible, findContainerByLabelText } from "./login-detect";
import { simulateUserFill } from "./fill-handler";
import { querySelectorAllDeep } from "./dom-query";
import { parseAutocompleteTokens } from "./identity-detect";
import { fillCustomDropdown, isCustomDropdown } from "./autofill/custom-dropdown";
import { formatIban, normalizeBic } from "./banking-fill";

export interface IdentityData {
  firstName?: string;
  lastName?: string;
  middleName?: string;
  fullName?: string;
  email?: string;
  phone?: string;
  address?: string;
  address2?: string;
  address3?: string;
  city?: string;
  zip?: string;
  state?: string;
  country?: string;
  company?: string;
  birthDate?: string;
  civility?: string;



  [key: string]: unknown;
}









function normalizeIdentityData(raw: Record<string, unknown>): IdentityData {
  const get = (k: string) =>
  raw[k] != null ? String(raw[k]) : undefined;
  return {
    firstName: get("firstName"),
    lastName: get("lastName"),
    middleName: get("middleName"),
    fullName: get("fullName"),
    email: get("email"),
    phone: get("phone"),
    address: get("address"),
    address2: get("address2") ?? get("address_2"),
    address3: get("address3") ?? get("address_3"),
    city: get("city"),
    zip: get("zip") ?? get("postalCode") ?? get("postal_code"),
    state: get("state") ?? get("province") ?? get("region") ?? get("département"),
    country: get("country") ?? get("countryCode"),
    company: get("company"),
    birthDate: get("birthDate") ?? get("birthdate") ?? get("dob"),
    civility: get("civility"),
    title: get("title"),
    gender: get("gender"),
    jobTitle: get("jobTitle"),
    department: get("department"),
    bankAccount: get("bankAccount"),
    iban: get("iban"),
    bic: get("bic"),
    routingNumber: get("routingNumber"),
    vat: get("vat"),
    occupation: get("occupation")
  };
}














const SCORE_AUTOCOMPLETE = 60;
const SCORE_NAME_ID_EXACT = 50;
const SCORE_NAME_ID_PARTIAL = 25;
const SCORE_PLACEHOLDER_ARIA = 15;
const SCORE_LABEL = 8;
const MATCH_THRESHOLD = 15;

function matchIdentityField(el: HTMLElement, hints: string[]): boolean {
  return scoreIdentityField(el, hints) >= MATCH_THRESHOLD;
}

function scoreIdentityField(el: HTMLElement, hints: string[]): number {
  const tag = (el.tagName || "").toLowerCase();
  if (tag !== "input" && tag !== "textarea" && tag !== "select") return 0;
  if (tag !== "select") {
    if ((el as HTMLInputElement).type === "hidden" || (el as HTMLInputElement).disabled || (el as HTMLInputElement).readOnly) return 0;
  }
  const inp = el as HTMLInputElement;
  const ac = (inp.autocomplete || inp.getAttribute("x-autocompletetype") || "").toLowerCase().trim();
  const name = (inp.name || "").toLowerCase();
  const id = (inp.id || "").toLowerCase();
  const ph = (inp.placeholder || "").toLowerCase();
  const aria = (inp.getAttribute("aria-label") || "").toLowerCase();
  const label = getAssociatedLabelText(inp).toLowerCase();
  const labelTop = getLabelTopText(inp);
  const labelLeft = getLabelLeftText(inp);
  const prevEl = inp.previousElementSibling;
  const prevElText = prevEl ? getTextFromNode(prevEl).toLowerCase() : "";
  const parentLabel = inp.closest("label") ? getTextFromNode(inp.closest("label")!).toLowerCase() : "";

  let score = 0;

  for (const h of hints) {

    if (ac === h || ac.includes(h)) {
      score += SCORE_AUTOCOMPLETE;
      break;
    }

    if (name === h || id === h) {
      score += SCORE_NAME_ID_EXACT;
      break;
    }

    if (name.includes(h) || id.includes(h)) {
      score = Math.max(score, SCORE_NAME_ID_PARTIAL);
    }

    if (ph.includes(h) || aria.includes(h)) {
      score = Math.max(score, SCORE_PLACEHOLDER_ARIA);
    }
  }


  if (score < MATCH_THRESHOLD) {
    const labelAll = [label, labelTop, labelLeft, prevElText, parentLabel].join(" ").replace(/\*/g, " ");

    const isAliasLabel = /nom de (cette |l[\u2019']|l')?adress|name of (this |the )?address|alias|nickname|label|étiquette|libellé/i.test(labelAll);
    if (!isAliasLabel) {
      for (const h of hints) {
        if (labelAll.includes(h)) {
          score = Math.max(score, SCORE_LABEL);
          break;
        }
      }
    }
  }

  return score;
}

function parseBirthDateParts(birthDate: string): {day: string;month: string;year: string;} | null {
  if (!birthDate || typeof birthDate !== "string") return null;
  const s = birthDate.trim();
  let day = "",month = "",year = "";
  let m;

  m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) {year = m[1];month = m[2];day = m[3];}

  if (!year) {
    m = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
    if (m) {day = m[1];month = m[2];year = m[3];}
  }

  if (!year) {
    m = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
    if (m && parseInt(m[1]) > 12) {day = m[1];month = m[2];year = m[3];} else
    if (m) {month = m[1];day = m[2];year = m[3];}
  }
  if (!year) return null;
  return { day: day.padStart(2, "0"), month: month.padStart(2, "0"), year };
}

function getDatePartContext(el: HTMLElement): string {
  const label = getAssociatedLabelText(el as HTMLInputElement);
  const ph = ((el as HTMLInputElement).placeholder || "").toLowerCase();
  const name = ((el as HTMLInputElement).name || "").toLowerCase();
  const id = ((el as HTMLInputElement).id || "").toLowerCase();
  return [label, ph, name, id].join(" ");
}

const MONTH_NAMES_FR = [
"", "janvier", "février", "mars", "avril", "mai", "juin",
"juillet", "août", "septembre", "octobre", "novembre", "décembre"];


function setSelectValue(select: HTMLSelectElement, value: string, options?: {tryMonthName?: boolean;}): boolean {
  const valLower = value.toLowerCase();

  for (const o of Array.from(select.options)) {
    if (o.value === value || o.value === valLower) {select.value = o.value;select.dispatchEvent(new Event("change", { bubbles: true }));return true;}
  }

  const unpadded = String(parseInt(value, 10));
  const padded = value.padStart(2, "0");
  for (const o of Array.from(select.options)) {
    if (o.value === unpadded || o.value === padded) {select.value = o.value;select.dispatchEvent(new Event("change", { bubbles: true }));return true;}
  }

  if (options?.tryMonthName) {
    const n = parseInt(value, 10);
    const monthName = MONTH_NAMES_FR[n] || "";
    for (const o of Array.from(select.options)) {
      const text = o.text.toLowerCase();
      if (text.includes(monthName) && monthName) {
        select.value = o.value;
        select.dispatchEvent(new Event("change", { bubbles: true }));
        return true;
      }
    }

    const enMonths = ["", "january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
    const enName = enMonths[n] || "";
    for (const o of Array.from(select.options)) {
      const text = o.text.toLowerCase();
      if (text.includes(enName) && enName) {
        select.value = o.value;
        select.dispatchEvent(new Event("change", { bubbles: true }));
        return true;
      }
    }
  }

  for (const o of Array.from(select.options)) {
    if (o.text.toLowerCase().includes(valLower)) {
      select.value = o.value;
      select.dispatchEvent(new Event("change", { bubbles: true }));
      return true;
    }
  }
  return false;
}

function fillBirthDateParts(identity: IdentityData, inputs: HTMLElement[]): void {
  if (!identity.birthDate) return;
  const parts = parseBirthDateParts(identity.birthDate);
  if (!parts) return;



  if (inputs.length === 1 && inputs[0].tagName.toLowerCase() === "input") {
    const inp = inputs[0] as HTMLInputElement;
    if (inp.type === "date") {
      simulateUserFill(inp, `${parts.year}-${parts.month}-${parts.day}`);
      return;
    }
    if (inp.type === "text" || inp.type === "tel" || !inp.type) {
      const ph = (inp.placeholder || "").toLowerCase();
      const ctx = getDatePartContext(inp).toLowerCase();
      const combined = ph + " " + ctx;

      if (/jj.*mm.*aaaa|dd.*mm.*yyyy/i.test(combined)) {
        simulateUserFill(inp, `${parts.day}/${parts.month}/${parts.year}`);
        return;
      }

      if (/mm.*dd.*yyyy/i.test(combined)) {
        simulateUserFill(inp, `${parts.month}/${parts.day}/${parts.year}`);
        return;
      }

      if (/yyyy.*mm.*dd|aaaa.*mm.*jj/i.test(combined)) {
        simulateUserFill(inp, `${parts.year}-${parts.month}-${parts.day}`);
        return;
      }

      if (/birth|naiss|date.*naissance|dob/i.test(combined)) {
        simulateUserFill(inp, `${parts.day}/${parts.month}/${parts.year}`);
        return;
      }
    }
  }


  const dayHints = ["day", "jour", "dd", "jj", "birth_day", "birthDay"];
  const monthHints = ["month", "mois", "mm", "birth_month", "birthMonth"];
  const yearHints = ["year", "ann\u00e9e", "annee", "yyyy", "aaaa", "birth_year", "birthYear"];
  for (const el of inputs) {
    const ctx = getDatePartContext(el);
    const tag = el.tagName.toLowerCase();
    if (tag === "select") {
      const sel = el as HTMLSelectElement;
      if (/day|jour|dd|jj/i.test(ctx)) {
        setSelectValue(sel, parts.day);
      } else if (/month|mois|mm/i.test(ctx)) {
        setSelectValue(sel, parts.month, { tryMonthName: true });
      } else if (/year|ann|yyyy|aaaa/i.test(ctx)) {
        setSelectValue(sel, parts.year);
      }
      continue;
    }
    if (tag === "input") {
      const inp = el as HTMLInputElement;
      if (inp.type === "date") {
        simulateUserFill(inp, `${parts.year}-${parts.month}-${parts.day}`);
        continue;
      }
      for (const hint of dayHints) {
        if (ctx.includes(hint)) {
          simulateUserFill(inp, parts.day);
          break;
        }
      }
      for (const hint of monthHints) {
        if (ctx.includes(hint)) {
          simulateUserFill(inp, parts.month);
          break;
        }
      }
      for (const hint of yearHints) {
        if (ctx.includes(hint)) {
          simulateUserFill(inp, parts.year);
          break;
        }
      }
    }
  }
}

function getRadioOptionText(radio: HTMLInputElement): string {
  const label = radio.closest("label");
  if (label) return getTextFromNode(label).toLowerCase();
  if (radio.id) {
    const lab = document.querySelector(`label[for="${radio.id}"]`);
    if (lab) return getTextFromNode(lab).toLowerCase();
  }
  const next = radio.nextSibling;
  if (next) return getTextFromNode(next).toLowerCase();
  return (radio.value || "").toLowerCase();
}

function fillCivilityRadios(identity: IdentityData): void {
  if (!identity.civility) return;
  const civ = identity.civility.toLowerCase().trim();
  const maleTerms = ["m", "mr", "monsieur", "homme", "male", "man", "sir", "mr.", "herr"];
  const femaleTerms = ["mme", "madame", "femme", "female", "woman", "mrs", "mrs.", "ms", "ms.", "miss", "mademoiselle", "frau"];
  const isMale = maleTerms.includes(civ);
  const isFemale = femaleTerms.includes(civ);
  if (!isMale && !isFemale) return;


  const allRadios = document.querySelectorAll<HTMLInputElement>("input[type='radio']");
  const civilityGroups = new Map<string, HTMLInputElement[]>();
  for (const r of allRadios) {
    if (!r.name) continue;
    const n = r.name.toLowerCase();
    if (/civil|gender|sex|titre|anrede|salut/i.test(n)) {
      let group = civilityGroups.get(r.name);
      if (!group) {group = [];civilityGroups.set(r.name, group);}
      group.push(r);
    }
  }

  for (const [, radios] of civilityGroups) {
    for (const r of radios) {
      const text = getRadioOptionText(r);
      const val = (r.value || "").toLowerCase();
      if (isMale) {
        if (/monsieur|mr\.?|homme|male|man|sir|herr|masculin/i.test(text + " " + val)) {
          r.checked = true;
          r.dispatchEvent(new Event("change", { bubbles: true }));
          r.dispatchEvent(new Event("click", { bubbles: true }));
          return;
        }
      }
      if (isFemale) {
        if (/madame|mme\.?|femme|female|woman|mrs\.?|ms\.?|miss|frau|féminin|feminin/i.test(text + " " + val)) {
          r.checked = true;
          r.dispatchEvent(new Event("change", { bubbles: true }));
          r.dispatchEvent(new Event("click", { bubbles: true }));
          return;
        }
      }
    }
  }


  const selects = document.querySelectorAll("select");
  for (const sel of selects) {
    const n = (sel.name || sel.id || "").toLowerCase();
    if (!/civil|gender|sex|titre|anrede|salut/i.test(n)) continue;
    for (const o of Array.from(sel.options)) {
      const text = o.text.toLowerCase();
      const val = o.value.toLowerCase();
      if (isMale && /monsieur|mr\.?|homme|male|man|sir|herr/i.test(text + " " + val)) {
        sel.value = o.value;
        sel.dispatchEvent(new Event("change", { bubbles: true }));
        return;
      }
      if (isFemale && /madame|mme\.?|femme|female|woman|mrs\.?|ms\.?|miss|frau/i.test(text + " " + val)) {
        sel.value = o.value;
        sel.dispatchEvent(new Event("change", { bubbles: true }));
        return;
      }
    }
  }
}

function isDatePartField(el: HTMLElement): boolean {
  const ctx = getDatePartContext(el);
  return /\bday\b|\bjour\b|\bdd\b|\bjj\b|\bmonth\b|\bmois\b|\bmm\b|\byear\b|\bann\b|\byyyy\b|\baaaa\b|\bbirth\b|\bnaiss\b/i.test(ctx);
}















function getFieldGroupKey(el: HTMLElement): string {
  const inp = el as HTMLInputElement;
  const acTokens = (inp.autocomplete || "").toLowerCase().split(/\s+/).filter(Boolean);


  const sectionTok = acTokens.find((t) => t.startsWith("section-"));
  const catTok = acTokens.find((t) => t === "shipping" || t === "billing");
  if (sectionTok || catTok) {
    const form = el.closest("form");
    let formKey: string;
    if (form) {
      formKey = form.id || form.getAttribute("name") || `f${Array.from(document.forms).indexOf(form)}`;
    } else {
      formKey = "__nofrm__";
    }
    return `${formKey}::${sectionTok || catTok}`;
  }


  const form = el.closest("form");
  if (form) {
    return `form::${form.id || form.getAttribute("name") || `f${Array.from(document.forms).indexOf(form)}`}`;
  }


  const container = el.closest("fieldset, [role='group'], section, .form-section, .checkout-section, [data-section]");
  if (container) {
    const id = container.id || (container.className ? container.className.toString().split(/\s+/).slice(0, 2).join(".") : "default");
    return `ctn::${id}`;
  }


  return "__default__";
}




function countIdentityFieldsInGroup(elements: HTMLElement[]): number {
  let score = 0;
  for (const el of elements) {
    const acTokens = parseAutocompleteTokens((el as HTMLInputElement).autocomplete || "");
    if (acTokens.length > 0) {
      score += 3;
      continue;
    }
    const name = ((el as HTMLInputElement).name || "").toLowerCase();
    if (/first|last|name|email|phone|address|city|zip|postal|country|company|state|province/i.test(name)) {
      score += 1;
    }
  }
  return score;
}







function pickBestGroup(
groups: Map<string, HTMLElement[]>,
anchorEl?: HTMLElement | null)
: string | null {
  if (groups.size === 0) return null;
  if (groups.size === 1) return groups.keys().next().value ?? null;


  if (anchorEl && isTrulyVisible(anchorEl)) {
    const anchorKey = getFieldGroupKey(anchorEl);
    if (groups.has(anchorKey)) return anchorKey;


    const anchorForm = anchorEl.closest("form");
    if (anchorForm) {
      const formId = anchorForm.id || anchorForm.getAttribute("name") || `f${Array.from(document.forms).indexOf(anchorForm)}`;
      const formKey = `form::${formId}`;
      if (groups.has(formKey)) return formKey;
    }
  }


  let bestKey: string | null = null;
  let bestScore = -1;
  for (const [key, elements] of groups) {
    const score = countIdentityFieldsInGroup(elements);
    if (score > bestScore) {
      bestScore = score;
      bestKey = key;
    }
  }

  return bestKey ?? groups.keys().next().value ?? null;
}

export async function fillIdentityForm(identity: IdentityData, anchorEl?: HTMLElement): Promise<boolean> {
  if (!identity) return false;



  identity = normalizeIdentityData(identity as Record<string, unknown>);
  const allInputs = querySelectorAllDeep<HTMLElement>("input, textarea, select").
  filter((el) => isTrulyVisible(el));


  const fillableInputs: HTMLElement[] = [];
  const datePartInputs: HTMLElement[] = [];

  for (const el of allInputs) {
    const tag = el.tagName.toLowerCase();


    if (isDatePartField(el)) {
      datePartInputs.push(el);
      continue;
    }


    if (tag === "input" && ((el as HTMLInputElement).type === "radio" || (el as HTMLInputElement).type === "checkbox")) continue;


    const elName = ((el as HTMLInputElement).name || "").toLowerCase();
    const elId = ((el as HTMLInputElement).id || "").toLowerCase();
    if (elName === "alias" || elId === "alias") continue;

    if ((el as HTMLInputElement).type === "search" || /search|query|find|captcha|coupon|discount|promo/i.test(elName + " " + elId)) continue;

    const honeypotLabel = getAssociatedLabelText(el as HTMLInputElement);
    if (/ignore this field|if you are human|honeypot|bot.?trap/i.test(honeypotLabel)) continue;

    fillableInputs.push(el);
  }


  const groups = new Map<string, HTMLElement[]>();
  for (const el of fillableInputs) {
    const key = getFieldGroupKey(el);
    let arr = groups.get(key);
    if (!arr) {arr = [];groups.set(key, arr);}
    arr.push(el);
  }


  const anchor = anchorEl ?? document.activeElement as HTMLElement ?? null;
  const targetKey = pickBestGroup(groups, anchor);
  const targetInputs = targetKey ? groups.get(targetKey) ?? [] : fillableInputs;


  let filled = false;
  const alreadyFilled = new Set<HTMLElement>();

  for (const el of targetInputs) {
    const tag = el.tagName.toLowerCase();





    const acTokens = parseAutocompleteTokens((el as HTMLInputElement).autocomplete || "");

    if (acTokens.length > 0 && !alreadyFilled.has(el)) {
      const acMap: Record<string, string | undefined> = {
        "given-name": identity.firstName,
        "family-name": identity.lastName,
        "additional-name": identity.middleName,
        "name": identity.fullName || (identity.firstName && identity.lastName ? `${identity.firstName} ${identity.lastName}` : undefined),
        "honorific-prefix": identity.civility,
        "email": identity.email,
        "tel": identity.phone,
        "tel-national": identity.phone,
        "street-address": identity.address,
        "address-line1": identity.address,
        "address-line2": identity.address2,
        "address-line3": identity.address3,
        "postal-code": identity.zip,
        "address-level2": identity.city,
        "address-level1": identity.state,
        "country": identity.country,
        "country-name": identity.country,
        "organization": identity.company,
        "bday": identity.birthDate
      };
      for (const tok of acTokens) {
        const acValue = acMap[tok];
        if (acValue) {
          if (tag === "select") {
            setSelectValue(el as HTMLSelectElement, acValue);
          } else {
            simulateUserFill(el as HTMLInputElement, acValue);
          }
          alreadyFilled.add(el);
          filled = true;
          break;
        }
      }
      if (alreadyFilled.has(el)) continue;
    }

    const fieldMap: Array<{hints: string[];value: string | undefined;excludeHints?: string[];format?: (v: string) => string;}> = [

    { hints: ["email", "e-mail", "courriel", "mail", "e_mail", "email-address", "e-mail-address",
      "correo", "correo-electronico", "corr.?el.?ctronico"],
      value: identity.email,
      excludeHints: ["mailbox", "mailing_list", "mailing-addr", "mail-addr"] },

    { hints: ["first", "prénom", "prenom", "given", "fname", "firstname",
      "first_name", "first-name", "f-name", "given-name", "first-n",
      "forename", "prénoms",
      "nombre", "vorname", "voornaam", "primeiro-nome", "primeiro_nome",
      "\\bnome\\b"],
      value: identity.firstName },

    { hints: ["middle", "m-name", "middle-name", "additional-name", "middle-initial",
      "middle-n", "middle-i", "middlename", "second-name", "deuxième prénom"],
      value: identity.middleName },

    { hints: ["last", "nom", "nom de famille", "family", "surname",
      "lname", "lastname", "last_name", "last-name", "l-name", "s-name",
      "family-name", "family-n", "last-n", "nom_famille", "familyname",
      "apellido", "nachname", "achternaam", "cognome", "sobrenome", "sobre-nome", "sobre_nome"],
      value: identity.lastName,
      excludeHints: ["nom de cette", "nom de l'", "alias", "prenom", "prénom", "first",
      "full", "given", "middle", "complet", "display", "user", "card", "cc-name"] },

    { hints: ["full name", "nom complet", "nom et prénom", "your name", "fullname", "full_name",
      "full-name", "your-name", "displayname", "display_name", "display-name", "name",
      "nombre completo", "vollst.?ndiger name", "vollstaendiger name", "nome completo", "volledige naam"],
      value: identity.fullName || (identity.firstName && identity.lastName ? `${identity.firstName} ${identity.lastName}` : undefined),
      excludeHints: ["first", "last", "user", "fname", "lname", "given", "family", "surname",
      "prenom", "prénom", "nom de famille", "nom_famille", "middle", "card-name",
      "cardholder", "cc-name", "vorname", "nachname", "apellido"] },

    { hints: ["phone", "téléphone", "telephone", "tel", "mobile", "cell", "gsm", "portable",
      "num_mobile", "cellphone", "mobile-phone", "phone-number",
      "tel.?fono", "teléfono", "celular", "m.?vil", "telefon", "handy",
      "telefono", "cellulare", "telefone", "telefoon", "mobiel"],
      value: identity.phone,
      excludeHints: ["phonetic"] },

    { hints: ["address2", "address_2", "address-2", "address-line2", "address-line-2",
      "addressline2", "addr-2", "street-2", "line2", "addr2", "complement", "complément",
      "apt", "suite", "unit", "building", "bâtiment", "batiment",
      "étage", "etage", "floor", "résidence", "residence"],
      value: identity.address2 },

    { hints: ["address3", "address_3", "address-3", "address-line3", "address-line-3",
      "addressline3", "addr-3", "street-3", "line3", "addr3"],
      value: identity.address3 },

    { hints: ["address", "adresse", "street", "rue", "line1", "addr", "address1", "address_1",
      "street_address", "streetaddress", "street-address", "domicile", "voie",
      "addr1", "address-line1", "address-1", "address-line-1", "addr-1", "street-1",
      "mailing-addr", "billing-addr", "mail-addr", "bill-addr",
      "direcci.?n", "dirección", "calle", "stra.?e", "strasse", "indirizzo", "via",
      "endere.?o", "endereço", "straat"],
      value: identity.address,
      excludeHints: ["email", "e-mail", "address2", "address_2", "address-2", "addressline2",
      "line2", "addr2", "addr-2", "street-2",
      "address3", "address_3", "address-3", "addressline3",
      "line3", "addr3", "addr-3", "street-3",
      "company", "entreprise", "society", "societe", "société", "organization",
      "province", "region", "state", "county", "departement", "département",
      "country", "pays", "city", "ville", "town", "commune", "locality",
      "postal", "zip", "code.?postal", "postcode"] },

    { hints: ["zip", "postal", "code postal", "postcode", "cp", "codepostal", "code_postal",
      "zipcode", "zip_code", "zip-code", "postalcode", "postal_code", "postal-code",
      "post-code", "address-zip", "address-postal", "address-code",
      "address-postal-code", "address-zip-code",
      "c.?digo postal", "código postal", "postleitzahl", "plz", "postcode", "postcode",
      "geboortedatum", "geboorte"],
      value: identity.zip },

    { hints: ["city", "ville", "town", "commune", "locality", "localité", "localite",
      "municipality", "loc_ville", "address-level-2", "address-city", "address-town",
      "ciudad", "pueblo", "stadt", "citt.?", "cidade", "stad(?!i)"],
      value: identity.city },

    { hints: ["state", "province", "region", "région", "département", "county", "departement",
      "district", "canton", "address-level-1", "address-state", "address-province",
      "estado", "provincia", "regi.?n", "región", "bundesland", "provincia", "regione",
      "prov.?ncia", "província", "provincie"],
      value: identity.state },

    { hints: ["country", "pays", "country_code", "countrycode",
      "country-code", "country-name", "address-country", "address-country-name",
      "address-country-code", "nationality", "nationalité", "nationalite",
      "pa.?s", "país", "land", "paese"],
      value: identity.country },

    { hints: ["company", "entreprise", "société", "societe", "organization", "organisation",
      "organization-name", "company-name", "org", "employer", "employeur",
      "business", "corp",
      "empresa", "compa.?a", "compañía", "firma", "gesellschaft", "unternehmen",
      "azienda", "societ.?", "ditta", "companhia", "bedrijf", "onderneming"],
      value: identity.company },

    { hints: ["job.?title", "jobtitle", "position", "profession", "fonction", "poste",
      "function", "title.?job", "beruf", "profesi.n", "professione", "beroep", "functie"],
      value: identity.jobTitle as string | undefined,
      excludeHints: ["gender", "civility", "civilité", "sex", "sir", "salutation"] },

    { hints: ["department", "departement", "service", "division", "abteilung",
      "departamento", "dipartimento", "afdeling"],
      value: identity.department as string | undefined,
      excludeHints: ["departement.*naissance", "ddn"] },

    { hints: ["bank.?account", "bankaccount", "account.?number", "compte.?bancaire",
      "rib", "bankkonto", "conta.?banc.ria", "conta.?bancaria", "cuenta.?bancaria",
      "numero.?conto", "bankrekening", "rekeningnummer", "cuenta de banco"],
      value: identity.bankAccount as string | undefined,
      excludeHints: ["iban", "bic", "swift", "routing"] },

    { hints: ["iban", "iban.?number", "iban.?code", "code.?iban", "iban.?nummer"],
      value: identity.iban as string | undefined,
      excludeHints: ["bic", "swift"],
      format: formatIban },

    { hints: ["bic", "swift", "swift.?code", "swift.?bic", "bic.?code", "bank.?identifier.?code",
      "code.?bic", "codice.?bic", "bic.?swift", "swift.?nummer"],
      value: identity.bic as string | undefined,
      excludeHints: ["iban"],
      format: normalizeBic },

    { hints: ["routing.?number", "routingnumber", "routing.?transit", "aba.?number", "aba.?routing",
      "sort.?code", "sortcode", "bank.?code", "blz", "bankleitzahl", "codice.?abi"],
      value: identity.routingNumber as string | undefined },

    { hints: ["vat", "tva", "vat.?number", "tax.?id", "tax.?number", "taxid", "steuer.?id",
      "nif", "cif", "siret", "siren", "nif.?number"],
      value: identity.vat as string | undefined,
      excludeHints: ["card", "cc-", "cartebancaire"] },

    { hints: ["occupation", "profession", "job", "employment", "ocupaci.n", "professione",
      "beroep"],
      value: identity.occupation as string | undefined },

    { hints: ["title", "honorific", "titre", "anrede", "tratamiento", "t.?tulo", "título",
      "salutation", "civility", "civilité", "aanhef"],
      value: identity.title as string | undefined,
      excludeHints: ["job", "position", "jobtitle", "title.?job"] },

    { hints: ["gender", "sex", "sesso", "geslacht", "sexo", "g.?nero", "género", "gênero",
      "geschlecht"],
      value: identity.gender as string | undefined }];


    for (const { hints, value, excludeHints, format } of fieldMap) {
      if (!value) continue;
      if (alreadyFilled.has(el)) break;

      if (matchIdentityField(el, hints)) {

        if (excludeHints && matchIdentityField(el, excludeHints)) continue;
        const fillValue = format ? format(value) : value;

        if (tag === "select") {



          if (isCustomDropdown(el)) {
            fillCustomDropdown(el, fillValue).catch(() => {});
          } else {
            setSelectValue(el as HTMLSelectElement, fillValue);
          }
        } else {
          simulateUserFill(el as HTMLInputElement, fillValue);
        }
        alreadyFilled.add(el);
        filled = true;
        break;
      }
    }
  }


  const targetDateParts = targetKey ?
  datePartInputs.filter((el) => getFieldGroupKey(el) === targetKey) :
  datePartInputs;
  if (identity.birthDate && targetDateParts.length > 0) {
    fillBirthDateParts(identity, targetDateParts);
    filled = true;
  }


  if (identity.civility) {
    fillCivilityRadios(identity);
    filled = true;
  }

  return filled;
}