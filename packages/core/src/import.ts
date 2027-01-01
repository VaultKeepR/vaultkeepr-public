



import { xchacha20poly1305 } from "@noble/ciphers/chacha.js";
import { randomBytes } from "@noble/ciphers/utils.js";
import { hmac } from "@noble/hashes/hmac.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { utf8ToBytes, bytesToHex, hexToBytes } from "@noble/hashes/utils.js";
import { deriveKeyFromPasswordArgon2, generateSaltArgon2 } from "./kdf-argon2";
import { secureCompare } from "./secure";

import type { CustomField, Vault, VaultEntry } from "./types";
import { createEmptyVault, createEntry } from "./vault";
import { isEncryptedExport, importEncryptedVault } from "./encrypted-export";
import { getCardBrand, getLast4, CARD_BRAND_LABELS } from "./cards";
import { isOnePassword1Pux, import1Pux } from "./import-1pux";
import { isKeePassXml, importKeePassXml } from "./import-keepass-xml";
import { isLastPassExport, importLastPass } from "./import-lastpass";
import { isDashlaneCsv, isDashlaneJson, importDashlaneCsv, importDashlaneJson } from "./import-dashlane";
import { isRoboFormExport, importRoboForm } from "./import-roboform";
import { isKeeperCsv, isKeeperJson, importKeeperCsv, importKeeperJson } from "./import-keeper";
import { isEnpassCsv, isEnpassJson, importEnpassCsv, importEnpassJson } from "./import-enpass";

export { isKeeperCsv, isKeeperJson, importKeeperCsv, importKeeperJson };


export interface SkippedItem {
  source: string;
  type: string;
  name: string;
  reason: string;
}

/** Thrown when a file is readable but its shape matches no supported format. */
export const UNRECOGNIZED_IMPORT_FORMAT = "UNRECOGNIZED_IMPORT_FORMAT";

interface BitwardenField {
  name?: string;
  value?: string;
  type?: number;
}

interface BitwardenFolder {
  id?: string;
  name?: string;
}

interface BitwardenLogin {
  type?: number;
  name?: string;
  notes?: string;
  favorite?: boolean;
  folderId?: string | null;
  secureNote?: {type?: number;};
  login?: {
    username?: string;
    password?: string;
    uris?: Array<{uri?: string;match?: number;}>;
    totp?: string;
  };
  card?: {
    cardholderName?: string;
    number?: string;
    expMonth?: string;
    expYear?: string;
    code?: string;
    brand?: string;
    cardTitle?: string;
  };
  identity?: {
    title?: string;
    firstName?: string;
    middleName?: string;
    lastName?: string;
    username?: string;
    email?: string;
    phone?: string;
    address1?: string;
    address2?: string;
    address3?: string;
    city?: string;
    state?: string;
    postalCode?: string;
    country?: string;
    company?: string;
    ssn?: string;
    passportNumber?: string;
    licenseNumber?: string;
  };
  fields?: BitwardenField[];
}

interface BitwardenExport {
  encrypted?: boolean;
  folders?: BitwardenFolder[];
  items?: BitwardenLogin[];
}

interface ProtonPassVault {
  name?: string;
  items?: ProtonPassItem[];
}

interface ProtonPassExtraField {
  fieldName?: string;
  field_name?: string;
  type?: string;
  data?: {
    content?: unknown;
    totpUri?: string;
    timestamp?: unknown;
  };
  content?: {text?: {content?: string;};hidden?: {content?: string;};};
}

interface ProtonPassSection {
  sectionName?: string;
  sectionFields?: ProtonPassExtraField[];
  fields?: ProtonPassExtraField[];
}

interface ProtonPassItemContent {
  itemUsername?: string;
  itemEmail?: string;
  item_username?: string;
  item_email?: string;
  login_email?: string;
  username?: string;
  email?: string;
  password?: string;
  urls?: string[] | string;
  totpUri?: string;
  totp_uri?: string;
  note?: string;
  sections?: ProtonPassSection[];
  extraPersonalDetails?: ProtonPassExtraField[];
  extraAddressDetails?: ProtonPassExtraField[];
  extraContactDetails?: ProtonPassExtraField[];
  extraWorkDetails?: ProtonPassExtraField[];
  extraSections?: ProtonPassSection[];
  [key: string]: unknown;
}

interface ProtonPassItem {
  type?: string | number;

  aliasEmail?: string;
  data?: {
    type?: string | number;
    content?: ProtonPassItemContent;
    metadata?: {name?: string;note?: string;itemUuid?: string;};
    extra_fields?: ProtonPassExtraField[];
    extraFields?: ProtonPassExtraField[];
  };
  content?: ProtonPassItemContent;
  extra_fields?: ProtonPassExtraField[];
  extraFields?: ProtonPassExtraField[];
}

interface ProtonPassExport {
  vaults?: Record<string, ProtonPassVault>;
}

function isJsonRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function jsonString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

export function isOnePasswordPif(content: string): boolean {
  const t = content.trim();
  if (t.includes('"items"') && t.includes('"login"') && t.includes('"type"'))
  return false;
  if (t.includes('"vaults"') && /^\s*\{\s*"vaults"\s*:/.test(t)) return false;
  return /"typeName"\s*:\s*"(?:webforms\.WebForm|passwords\.Password)"/i.test(
    t
  );
}

export function import1PasswordPif(content: string): Vault {
  const vault = createEmptyVault();
  const lines = content.split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line.startsWith("{")) continue;
    let obj: Record<string, unknown>;
    try {
      obj = JSON.parse(line) as Record<string, unknown>;
    } catch {
      continue;
    }
    const typeName = String(obj.typeName ?? "");
    const location =
    typeof obj.location === "string" ? obj.location.trim() : "";
    const sc = obj.secureContents as Record<string, unknown> | undefined;

    if (/webforms\.WebForm/i.test(typeName)) {
      let url =
      typeof obj.overviewURL === "string" ?
      obj.overviewURL.trim() :
      location;

      const urls = Array.isArray(sc?.URLs) ?
      sc.URLs as Array<{url?: string;label?: string;}> :
      [];
      if (!url && urls.length > 0) {
        url = urls[0].url ?? "";
      }
      let username = "";
      let password = "";
      let totpSecret: string | undefined;
      const notes =
      typeof sc?.notesPlain === "string" ? sc.notesPlain.trim() : "";
      const fields = Array.isArray(sc?.fields) ?
      sc.fields as Record<string, unknown>[] :
      [];
      for (const f of fields) {
        const des = String(f.designation ?? f.name ?? "").toLowerCase();
        const val = typeof f.value === "string" ? f.value : "";
        if (
        des === "username" ||
        des === "email" ||
        des === "user" ||
        des === "login")
        {
          if (val) username = val;
        } else if (des === "password" || des === "passwd") {
          if (val) password = val;
        } else if (
        des === "url" ||
        des === "website" ||
        des === "hostname" ||
        String(f.name) === "URL")
        {
          if (val) url = val;
        }
      }

      const sections = Array.isArray(sc?.sections) ?
      sc.sections as Record<string, unknown>[] :
      [];
      for (const section of sections) {
        const sFields = Array.isArray(section?.fields) ?
        section.fields as Record<string, unknown>[] :
        [];
        for (const sf of sFields) {
          const sfKind = String(sf?.k ?? sf?.inputType ?? "").toUpperCase();
          const sfLabel = String(sf?.t ?? sf?.n ?? "").toLowerCase();
          const sfVal = typeof sf?.v === "string" ? sf.v : "";
          if (
          sfKind === "TOTP" ||
          sfLabel.includes("one-time") ||
          sfLabel.includes("totp") ||
          sfLabel.includes("2fa") ||
          sfLabel.includes("otp"))
          {
            const extracted = extractTotpSecret(sfVal);
            if (extracted) {
              totpSecret = extracted.secret;
              break;
            }

            if (/^[A-Z2-7]{16,}$/i.test(sfVal.trim())) {
              totpSecret = sfVal.trim().toUpperCase();
              break;
            }
          }
        }
        if (totpSecret) break;
      }
      if (!url && !username && !password) continue;

      const entryUrls = urls.
      filter((u) => u.url?.trim()).
      map((u) => ({ uri: u.url!.trim() }));
      vault.entries.push(
        createEntry({
          url,
          username,
          password,
          notes: notes || undefined,
          totpSecret,
          folder: "identifiants",
          ...(entryUrls.length > 0 ? { urls: entryUrls } : {})
        })
      );
    } else if (/passwords\.Password/i.test(typeName)) {
      const password =
      typeof sc?.password === "string" ?
      sc.password :
      typeof (sc as {fields?: {value?: string;}[];})?.fields?.[0]?.
      value === "string" ?
      String(
        (sc as {fields: {value?: string;}[];}).fields[0]?.value ?? ""
      ) :
      "";
      const username =
      typeof sc?.username === "string" ?
      sc.username :
      typeof sc?.account === "string" ?
      sc.account :
      "";
      const url = location || (typeof sc?.url === "string" ? sc.url : "");
      const notes =
      typeof sc?.notesPlain === "string" ? sc.notesPlain.trim() : "";
      if (!url && !username && !password) continue;
      vault.entries.push(
        createEntry({
          url,
          username,
          password,
          notes: notes || undefined
        })
      );
    } else if (/securenotes\.SecureNote/i.test(typeName)) {

      const title = (typeof obj.title === "string" ? obj.title : "").trim();
      const noteText =
      typeof sc?.notesPlain === "string" ? sc.notesPlain.trim() : "";
      if (!title && !noteText) continue;
      vault.entries.push(
        createEntry({
          url: "",
          username: title,
          password: "",
          title: title || undefined,
          notes: noteText || undefined,
          folder: "notes"
        })
      );
    } else if (/identities\.Identity/i.test(typeName)) {

      const title = (typeof obj.title === "string" ? obj.title : "").trim();
      const firstName = String(sc?.firstname ?? "").trim();
      const lastName = String(sc?.lastname ?? "").trim();
      const fullName = [firstName, lastName].filter(Boolean).join(" ") || title;
      if (!fullName) continue;
      const identityData: Record<string, string> = {
        firstName,
        lastName,
        email: String(sc?.email ?? "").trim(),
        phone: String(sc?.homephone ?? sc?.phone ?? "").trim()
      };
      const addr = sc?.address as Record<string, unknown> | undefined;
      if (addr) {
        identityData.address = String(addr.street ?? "").trim();
        identityData.city = String(addr.city ?? "").trim();
        identityData.postalCode = String(addr.zip ?? "").trim();
        identityData.country = String(addr.country ?? "").trim();
      }
      vault.entries.push(
        createEntry({
          url: "",
          username: fullName,
          password: "",
          title: title || undefined,
          notes: JSON.stringify(identityData),
          folder: "identites"
        })
      );
    } else if (/wallet\.(?:financial\.)?(?:Credit)?Card/i.test(typeName)) {

      const title = (typeof obj.title === "string" ? obj.title : "").trim();
      const ccnum = String(sc?.ccnum ?? "").replace(/\D/g, "");
      if (ccnum.length < 13) continue;
      const brand = getCardBrand(ccnum);
      const last4 = getLast4(ccnum);
      const brandLabel = brand ? CARD_BRAND_LABELS[brand] : "Card";
      const rawExpiry = String(sc?.expiry ?? "");
      const expiry = /^(\d{2})(\d{2})$/.test(rawExpiry) ?
      rawExpiry.slice(0, 2) + "/" + rawExpiry.slice(2) :
      rawExpiry;
      vault.entries.push(
        createEntry({
          url: "",
          username: `${brandLabel} •••• ${last4}`,
          password: ccnum,
          title: title || undefined,
          notes: JSON.stringify({
            brand,
            last4,
            expiry,
            cvv: String(sc?.cvv ?? "").trim(),
            cardholderName: String(sc?.cardholder ?? "").trim()
          }),
          notesMasked: true,
          folder: "cartes"
        })
      );
    }
  }
  return vault;
}

export function isBitwardenJson(content: string): boolean {
  const trimmed = content.trim();
  if (!trimmed.startsWith("{")) return false;
  let data: Record<string, unknown>;
  try {
    const parsed = JSON.parse(trimmed);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return false;
    data = parsed as Record<string, unknown>;
  } catch {
    return false;
  }
  if (!Array.isArray(data.items)) return false;
  return typeof data.encrypted === "boolean" || Array.isArray(data.folders);
}

export function importBitwardenJson(json: string): Vault {
  const parsed: unknown = JSON.parse(json);
  if (!isJsonRecord(parsed)) {
    throw new Error("Invalid Bitwarden export: expected a JSON object.");
  }
  const data = parsed as BitwardenExport;
  if (data.encrypted) {
    throw new Error(
      "Encrypted Bitwarden export not supported. Please export unencrypted JSON."
    );
  }

  const vault = createEmptyVault();
  const items = data.items ?? [];
  if (!Array.isArray(items)) {
    throw new Error("Invalid Bitwarden export: items must be an array.");
  }
  const folders = data.folders ?? [];
  if (!Array.isArray(folders)) {
    throw new Error("Invalid Bitwarden export: folders must be an array.");
  }
  const folderNames = new Map<string, string>();
  for (const folder of folders) {
    if (folder?.id && typeof folder.name === "string" && folder.name.trim()) {
      folderNames.set(folder.id, folder.name.trim());
    }
  }
  const folderNameFor = (item: BitwardenLogin): string | undefined => {
    if (!item.folderId) return undefined;
    return folderNames.get(item.folderId);
  };

  for (const rawItem of items) {
    if (!isJsonRecord(rawItem)) continue;
    const item = rawItem as unknown as BitwardenLogin;
    const favorite = !!item.favorite;
    const title = typeof item.name === "string" && item.name ? item.name : undefined;
    const notes = typeof item.notes === "string" ? item.notes : undefined;
    const customGroup = folderNameFor(item);


    const customFields: {name: string;value: string;type: "text" | "hidden";}[] = [];
    if (Array.isArray(item.fields)) {
      for (const rawField of item.fields) {
        if (!isJsonRecord(rawField)) continue;
        const f = rawField as BitwardenField;
        if (typeof f.name === "string" && f.name && f.value !== undefined) {
          customFields.push({
            name: f.name,
            value: String(f.value ?? ""),
            type: f.type === 1 ? "hidden" : "text"
          });
        }
      }
    }


    const card = isJsonRecord(item.card) ? item.card as BitwardenLogin["card"] : undefined;
    if (card && typeof card.number === "string" && card.number) {
      const cardNum = card.number.replace(/\D/g, "");
      if (cardNum.length < 13) continue;
      const brand = getCardBrand(cardNum);
      const last4 = getLast4(cardNum);
      const brandLabel = brand ? CARD_BRAND_LABELS[brand] : "Card";
      const expMonth = String(card.expMonth ?? "").padStart(2, "0");
      const expYear = String(card.expYear ?? "").slice(-2);
      const expiry = expMonth && expYear ? `${expMonth}/${expYear}` : "";
      const cardTitle = typeof card.cardTitle === "string" && card.cardTitle ? card.cardTitle : undefined;
      vault.entries.push(
        createEntry({
          url: "",
          username: `${brandLabel} •••• ${last4}`,
          password: cardNum,
          title,
          notes: JSON.stringify({
            brand,
            last4,
            expiry,
            cvv: jsonString(card.code).trim(),
            cardholderName: jsonString(card.cardholderName).trim(),
            ...(cardTitle ? { cardTitle } : {}),
            ...(notes ? { userNotes: notes } : {})
          }),
          notesMasked: true,
          folder: "cartes",
          favorite,
          ...(customGroup ? { customGroup } : {}),
          ...(customFields.length > 0 ? { customFields } : {})
        })
      );
      continue;
    }


    const identity = isJsonRecord(item.identity) ? item.identity as BitwardenLogin["identity"] : undefined;
    if (identity && Object.values(identity).some((value) => typeof value === "string" && value.trim().length > 0)) {
      const ident = identity;
      const fullName = [jsonString(ident.firstName), jsonString(ident.lastName)].filter(Boolean).join(" ") || jsonString(ident.username) || title || "";
      vault.entries.push(
        createEntry({
          url: "",
          username: fullName,
          password: "",
          title: title ?? fullName,
          notes: JSON.stringify({
            ...ident,
            firstName: jsonString(ident.firstName),
            middleName: jsonString(ident.middleName),
            lastName: jsonString(ident.lastName),
            email: jsonString(ident.email),
            phone: jsonString(ident.phone),
            address1: jsonString(ident.address1),
            address2: jsonString(ident.address2),
            address3: jsonString(ident.address3),
            city: jsonString(ident.city),
            state: jsonString(ident.state),
            postalCode: jsonString(ident.postalCode),
            country: jsonString(ident.country),
            company: jsonString(ident.company),
            ssn: jsonString(ident.ssn),
            passportNumber: jsonString(ident.passportNumber),
            licenseNumber: jsonString(ident.licenseNumber),
            ...(notes ? { userNotes: notes } : {})
          }),
          folder: "identites",
          favorite,
          ...(customGroup ? { customGroup } : {}),
          ...(customFields.length > 0 ? { customFields } : {})
        })
      );
      continue;
    }


    const login = isJsonRecord(item.login) ? item.login as NonNullable<BitwardenLogin["login"]> : undefined;
    if (!login) {
      if (title || notes || customFields.length > 0) {
        vault.entries.push(
          createEntry({
            url: "",
            username: "",
            password: "",
            title,
            notes: notes || undefined,
            folder: "notes",
            favorite,
            ...(customGroup ? { customGroup } : {}),
            ...(customFields.length > 0 ? { customFields } : {})
          })
        );
      }
      continue;
    }


    const rawUris = Array.isArray(login.uris) ? login.uris : [];
    const firstUri = rawUris[0];
    const url = isJsonRecord(firstUri) ? jsonString(firstUri.uri) : "";

    const urls = rawUris.
    filter((u): u is Record<string, unknown> => isJsonRecord(u) && typeof u.uri === "string" && u.uri.trim().length > 0).
    map((u) => {
      const result: {uri: string;matchType?: "exact" | "hostname" | "baseDomain" | "never";} = { uri: (u.uri as string).trim() };


      const mt = u.match;
      if (mt === 0 || mt === undefined) result.matchType = "baseDomain";else
      if (mt === 1) result.matchType = "hostname";else
      if (mt === 3) result.matchType = "exact";else
      if (mt === 5) result.matchType = "never";

      return result;
    });
    let username = jsonString(login.username);
    if (!username && Array.isArray(item.fields)) {
      const fieldNames = [
      "username",
      "email",
      "login",
      "user",
      "identifiant",
      "mail"];

      for (const rawField of item.fields) {
        if (!isJsonRecord(rawField)) continue;
        const f = rawField as BitwardenField;
        if (typeof f.name !== "string" || typeof f.value !== "string") continue;
        const n = f.name.toLowerCase();
        if (fieldNames.some((fn) => n === fn || n.includes(fn))) {
          const v = f.value.trim();
          if (v) {
            username = v;
            break;
          }
        }
      }
    }
    if (!username && typeof item.name === "string" && item.name.includes("@")) username = item.name.trim();
    const password = jsonString(login.password);


    let totpSecret: string | undefined;
    let totpAlgorithm: string | undefined;
    if (typeof login.totp === "string" && login.totp) {
      const raw = login.totp.trim();

      const fromUri = extractTotpSecret(raw);
      if (fromUri) {
        totpSecret = fromUri.secret;
        totpAlgorithm = fromUri.algorithm;
      } else if (/^[A-Z2-7]{16,}$/i.test(raw)) {
        totpSecret = raw.toUpperCase();
      }
    }

    if (!url && !username && !password) {
      if (title || notes || customFields.length > 0 || totpSecret) {
        vault.entries.push(
          createEntry({
            url: "",
            username: "",
            password: "",
            title,
            notes: notes || undefined,
            totpSecret,
            totpAlgorithm,
            favorite,
            folder: "notes",
            ...(customGroup ? { customGroup } : {}),
            ...(customFields.length > 0 ? { customFields } : {})
          })
        );
      }
      continue;
    }

    vault.entries.push(
      createEntry({
        url,
        username,
        password,
        title,
        notes: notes || undefined,
        totpSecret,
        totpAlgorithm,
        favorite,
        folder: "identifiants",
        ...(customGroup ? { customGroup } : {}),
        ...(urls.length > 0 ? { urls } : {}),
        ...(customFields.length > 0 ? { customFields } : {})
      })
    );
  }

  return vault;
}

function normalizeCsvHeaderCell(h: string): string {
  return h.
  replace(/^\ufeff/, "").
  replace(/^["']|["']$/g, "").
  trim().
  toLowerCase();
}

function detectCsvDelimiter(headerLine: string): "," | ";" | "\t" {
  const tabs = (headerLine.match(/\t/g) || []).length;
  const commas = (headerLine.match(/,/g) || []).length;
  const semis = (headerLine.match(/;/g) || []).length;
  if (tabs >= Math.max(commas, semis) && tabs > 0) return "\t";
  if (semis > commas) return ";";
  return ",";
}

function headerMatchesUrl(n: string): boolean {
  if (
  n === "url" ||
  n === "website" ||
  n === "websites" ||
  n === "site" ||
  n === "domain" ||
  n === "hostname" ||
  n === "host" ||
  n === "login_uri" ||
  n === "login_url")

  return true;
  if (n.includes("url") && !n.includes("username")) return true;
  if (
  n.includes("website") ||
  n.includes("web address") ||
  n.includes("primary url") ||
  n.includes("primary_url"))

  return true;
  return false;
}

function headerMatchesUser(n: string): boolean {
  if (
  n === "username" ||
  n === "user" ||
  n === "login" ||
  n === "email" ||
  n === "e-mail" ||
  n === "e mail" ||
  n === "userid" ||
  n === "login_username" ||
  n === "loginuser")

  return true;
  if (n.includes("user name") || n.includes("username")) return true;
  if (n.includes("login") && n.includes("user")) return true;
  if (n.includes("email") && !n.includes("password")) return true;
  return false;
}

/**
 * Ambiguous headers that only map to the username column when no explicit
 * username/email column exists. 1Password CSV exports carry an `account`
 * column (the account display name) next to `login_username`; matching
 * `account` first would import "GitHub" instead of the real user name.
 */
function headerMatchesUserFallback(n: string): boolean {
  return n === "account" || n === "account name";
}

function headerMatchesPassword(n: string): boolean {
  if (
  n === "password" ||
  n === "passwd" ||
  n === "pass" ||
  n === "mot de passe")

  return true;
  if (
  n.includes("password") &&
  !n.includes("username") &&
  !n.includes("strength") &&
  !n.includes("history"))

  return true;
  return false;
}

function headerMatchesTotp(n: string): boolean {
  if (
  n === "totp" ||
  n === "totp_secret" ||
  n === "totpsecret" ||
  n === "otp" ||
  n === "2fa" ||
  n === "otpauth" ||
  n === "authenticator" ||
  n === "otpsecret")

  return true;
  if (
  n.includes("totp") ||
  n.includes("one-time") ||
  n.includes("otp") ||
  n.includes("2fa") ||
  n.includes("authenticator"))

  return true;
  return false;
}

function headerMatchesName(n: string): boolean {
  return n === "name" || n === "title" || n === "treasure_name";
}



function parseCsvRows(
raw: string,
delimiter: "," | ";" | "\t")
: string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = "";
  let inQuotes = false;

  for (let i = 0; i < raw.length; i++) {
    const c = raw[i];
    const next = raw[i + 1];

    if (inQuotes) {
      if (c === '"' && next === '"') {

        currentCell += '"';
        i++;
      } else if (c === '"') {
        inQuotes = false;
      } else {
        currentCell += c;
      }
    } else {
      if (c === '"') {
        inQuotes = true;
      } else if (c === "\r") {

        if (next === "\n") continue;
        currentRow.push(currentCell.trim());
        rows.push(currentRow);
        currentRow = [];
        currentCell = "";
      } else if (c === "\n") {
        currentRow.push(currentCell.trim());
        rows.push(currentRow);
        currentRow = [];
        currentCell = "";
      } else if (delimiter === "\t" ? c === "\t" : c === delimiter) {
        currentRow.push(currentCell.trim());
        currentCell = "";
      } else {
        currentCell += c;
      }
    }
  }


  currentRow.push(currentCell.trim());
  if (currentRow.length > 1 || currentRow.length === 1 && currentRow[0] !== "") {
    rows.push(currentRow);
  }

  return rows;
}

function findCsvColumnIndices(headers: string[]): {
  urlIdx: number;
  userIdx: number;
  passIdx: number;
  totpIdx: number;
  notesIdx: number;
  nameIdx: number;
  folderIdx: number;
} {
  const normalized = headers.map(normalizeCsvHeaderCell);
  const urlIdx = normalized.findIndex(headerMatchesUrl);
  let userIdx = normalized.findIndex(headerMatchesUser);
  if (userIdx === -1) userIdx = normalized.findIndex(headerMatchesUserFallback);
  const passIdx = normalized.findIndex(headerMatchesPassword);
  const totpIdx = normalized.findIndex(headerMatchesTotp);
  const notesIdx = normalized.findIndex(
    (n) =>
    n === "notes" ||
    n === "note" ||
    n === "extra" ||
    n === "comments" ||
    n === "comment" ||
    n === "remarques" ||
    n === "rf_note"
  );
  const nameIdx = normalized.findIndex(headerMatchesName);
  const folderIdx = normalized.findIndex(
    (n) =>
    n === "folder" ||
    n === "grouping"
  );
  return { urlIdx, userIdx, passIdx, totpIdx, notesIdx, nameIdx, folderIdx };
}




function parseCsvNoteExtras(
rawNote: string | undefined)
: {totpSecret: string | undefined;customFields: {name: string;value: string;type: "text";}[];} {
  if (!rawNote) return { totpSecret: undefined, customFields: [] };
  const lines = rawNote.split("\n");
  let totpSecret: string | undefined;
  const customFields: {name: string;value: string;type: "text";}[] = [];

  for (const line of lines) {
    // Linear scans (the former /^TOTP:\s+(.+)$/ and /^Fields:\s+(.+)$/
    // backtracked quadratically on whitespace floods — CodeQL
    // js/polynomial-redos).
    if (line.startsWith("TOTP:")) {
      let j = 5;
      while (j < line.length && /\s/.test(line.charAt(j))) j++;
      if (j > 5 && j < line.length) {
        totpSecret = line.slice(j).trim();
        continue;
      }
    }
    if (line.startsWith("Fields:")) {
      let j = 7;
      while (j < line.length && /\s/.test(line.charAt(j))) j++;
      if (j > 7 && j < line.length) {
        const entries = line.slice(j).split("|");
      for (const entry of entries) {
        const colonIdx = entry.indexOf(":");
        if (colonIdx > 0) {
          customFields.push({
            name: entry.slice(0, colonIdx).trim(),
            value: entry.slice(colonIdx + 1).trim(),
            type: "text"
          });
        }
      }
    }
  }
  }

  return { totpSecret, customFields };
}

export function importCsv(csv: string): Vault {
  const vault = createEmptyVault();
  const raw = csv.trim();
  if (!raw) return vault;

  const delimiter = detectCsvDelimiter(raw.includes("\n") ? raw.split(/\r?\n/)[0] : raw);


  const rows = parseCsvRows(raw, delimiter);
  if (rows.length < 2) return vault;




  const headerCells = rows[0];
  const headerColCount = headerCells.length;
  const mergedRows = rows.filter((row, i) => i === 0 || row.length >= headerColCount);
  const { urlIdx, userIdx, passIdx, totpIdx, notesIdx, nameIdx, folderIdx } =
  findCsvColumnIndices(headerCells);

  for (let i = 1; i < mergedRows.length; i++) {
    const values = mergedRows[i];
    const url = urlIdx >= 0 ? values[urlIdx] ?? "" : "";
    const username = userIdx >= 0 ? values[userIdx] ?? "" : "";
    const password = passIdx >= 0 ? values[passIdx] ?? "" : "";
    const notes = notesIdx >= 0 ? values[notesIdx] ?? "" : "";
    const title = nameIdx >= 0 ? values[nameIdx] ?? "" : "";
    const folder = folderIdx >= 0 ? (values[folderIdx] ?? "").trim() : "";


    const { totpSecret: noteTotp, customFields: noteFields } =
    parseCsvNoteExtras(notes);


    let totpSecret = noteTotp;
    let totpAlgorithm: string | undefined;
    if (totpIdx >= 0) {
      const rawTotp = (values[totpIdx] ?? "").trim();
      if (rawTotp) {
        const fromUri = extractTotpSecret(rawTotp);
        if (fromUri) {
          totpSecret = fromUri.secret;
          totpAlgorithm = fromUri.algorithm;
        } else if (/^[A-Z2-7]{16,}$/i.test(rawTotp)) {
          totpSecret = rawTotp.toUpperCase();
        }
      }
    }

    const hasData = url || username || password;
    if (!hasData) continue;

    vault.entries.push(
      createEntry({
        url,
        username,
        password,
        title: title || undefined,
        notes: notes || undefined,
        totpSecret,
        totpAlgorithm,
        folder: folder || "identifiants",
        ...(noteFields.length > 0 ? { customFields: noteFields } : {})
      })
    );
  }

  return vault;
}

export function isProtonPassExport(jsonStr: string): boolean {
  try {
    const data = JSON.parse(jsonStr.trim()) as {vaults?: unknown;};
    return typeof data?.vaults === "object" && data.vaults !== null;
  } catch {
    return false;
  }
}

function protonPassExtraFieldValue(field: ProtonPassExtraField): string {
  const direct = field?.data?.content ?? field?.data?.totpUri ?? field?.data?.timestamp;
  if (typeof direct === "string") return direct;
  if (direct !== undefined && direct !== null) {
    try {
      return JSON.stringify(direct);
    } catch {
      return String(direct);
    }
  }
  const legacy = field?.content?.text?.content ?? field?.content?.hidden?.content;
  return typeof legacy === "string" ? legacy : "";
}

function protonPassSectionsToFields(sections: unknown): ProtonPassExtraField[] {
  if (!Array.isArray(sections)) return [];
  const fields: ProtonPassExtraField[] = [];
  for (const section of sections) {
    if (!section || typeof section !== "object") continue;
    const s = section as ProtonPassSection;
    if (Array.isArray(s.sectionFields)) fields.push(...s.sectionFields);
    if (Array.isArray(s.fields)) fields.push(...s.fields);
  }
  return fields;
}

function protonPassExtraFields(item: ProtonPassItem, content?: ProtonPassItemContent): ProtonPassExtraField[] {
  const fields: ProtonPassExtraField[] = [];
  const addArray = (value: unknown): void => {
    if (Array.isArray(value)) fields.push(...(value as ProtonPassExtraField[]));
  };
  addArray(item?.data?.extraFields);
  addArray(item?.data?.extra_fields);
  addArray(item?.extraFields);
  addArray(item?.extra_fields);
  const effectiveContent = content ?? (isJsonRecord(item?.data) ? item.data.content : undefined) ?? (isJsonRecord(item) ? item.content : undefined);
  if (isJsonRecord(effectiveContent)) {
    const ec = effectiveContent as ProtonPassItemContent;
    fields.push(...protonPassSectionsToFields(ec.sections));
    fields.push(...protonPassSectionsToFields(ec.extraSections));
    addArray(ec.extraPersonalDetails);
    addArray(ec.extraAddressDetails);
    addArray(ec.extraContactDetails);
    addArray(ec.extraWorkDetails);
  }
  return fields;
}

function collectProtonPassCustomFields(item: ProtonPassItem, content?: ProtonPassItemContent): CustomField[] {
  const result: CustomField[] = [];
  for (const field of protonPassExtraFields(item, content)) {
    if (!isJsonRecord(field)) continue;
    const name = String(field.fieldName ?? field.field_name ?? "").trim();
    if (!name) continue;
    const value = protonPassExtraFieldValue(field);
    if (!value) continue;
    const rawType = String(field.type ?? "").toLowerCase();
    result.push({
      name,
      value,
      type: rawType === "hidden" || rawType === "totp" ? "hidden" : "text"
    });
  }
  return result;
}

function extractFromExtraFields(
item: ProtonPassItem,
fieldNames: string[])
: string | undefined {
  for (const f of protonPassExtraFields(item)) {
    if (!isJsonRecord(f)) continue;
    const name = String(f.fieldName ?? f.field_name ?? "").toLowerCase();
    if (fieldNames.some((n) => name === n || name.includes(n))) {
      const text = protonPassExtraFieldValue(f);
      if (text.trim()) return text.trim();
    }
  }
  return undefined;
}

function firstNonEmpty(...values: (string | undefined)[]): string {
  for (const v of values) {
    const s = typeof v === "string" ? v.trim() : "";
    if (s) return s;
  }
  return "";
}

function extractTotpSecret(
uri: unknown)
: {secret: string;algorithm?: string;} | undefined {
  if (typeof uri !== "string" || !uri.includes("secret=")) return undefined;
  const secretMatch = uri.match(/secret=([A-Z2-7]+)/i);
  if (!secretMatch?.[1]) return undefined;
  const secret = secretMatch[1];

  let algorithm: string | undefined;
  try {
    const url = new URL(uri);
    const rawAlgo = (url.searchParams.get("algorithm") ?? "SHA1").
    toUpperCase().
    replace(/[^A-Z0-9]/g, "");
    if (rawAlgo === "SHA256" || rawAlgo === "SHA2256") algorithm = "SHA-256";else
    if (rawAlgo === "SHA512" || rawAlgo === "SHA2512")
    algorithm = "SHA-512";

  } catch {

  }
  return { secret, algorithm };
}

export function importProtonPassJson(json: string): Vault {
  const parsed: unknown = JSON.parse(json);
  if (!isJsonRecord(parsed)) {
    throw new Error("Invalid Proton Pass export: expected a JSON object.");
  }
  const data = parsed as ProtonPassExport;
  const vault = createEmptyVault();
  const vaults = data.vaults ?? {};
  if (!isJsonRecord(vaults) && !Array.isArray(vaults)) {
    throw new Error("Invalid Proton Pass export: vaults must be an object.");
  }

  for (const rawVault of Object.values(vaults)) {
    if (!isJsonRecord(rawVault)) continue;
    const v = rawVault as unknown as ProtonPassVault;
    if (v.name === "Recycle Bin") continue;
    const items = v.items ?? [];
    if (!Array.isArray(items)) {
      throw new Error("Invalid Proton Pass export: items must be an array.");
    }
    for (const rawItem of items) {
      if (!isJsonRecord(rawItem)) continue;
      const item = rawItem as unknown as ProtonPassItem;
      const dataObject = isJsonRecord(item.data) ? item.data : undefined;
      const content = isJsonRecord(dataObject?.content) ? dataObject.content as ProtonPassItemContent : isJsonRecord(item.content) ? item.content as ProtonPassItemContent : undefined;
      const metadata = isJsonRecord(dataObject?.metadata) ? dataObject.metadata : undefined;
      const metadataName = typeof metadata?.name === "string" ? metadata.name : "";
      const metadataNote = typeof metadata?.note === "string" ? metadata.note : "";
      const rawType = item.type ?? dataObject?.type ?? "";

      const NUMERIC_TYPE_MAP: Record<number, string> = {
        1: "login",
        2: "note",
        3: "alias",
        4: "creditcard"
      };
      const type =
      typeof rawType === "number" ?
      NUMERIC_TYPE_MAP[rawType] ?? String(rawType) :
      String(rawType).toLowerCase().replace(/_/g, "");

      if (type === "login" || type === "alias") {
        const dataAsContent = dataObject as ProtonPassItemContent | undefined;
        const c = content ?? dataAsContent;
        let username = firstNonEmpty(
          c?.itemUsername,
          c?.item_username,
          c?.itemEmail,
          c?.item_email,
          c?.login_email,
          c?.username,
          c?.email,
          extractFromExtraFields(item, [
          "username",
          "email",
          "login",
          "user",
          "identifiant",
          "mail"]
          )
        );

        if (!username && type === "alias" && typeof item.aliasEmail === "string") {
          username = item.aliasEmail.trim();
        }
        if (!username && metadataName.includes("@"))
        username = metadataName.trim();
        const password = typeof c?.password === "string" ? c.password : "";
        const urls = c?.urls;
        const url = Array.isArray(urls) ?
        typeof urls[0] === "string" ? urls[0] : "" :
        typeof urls === "string" ?
        urls :
        "";

        let entryUrls: {uri: string;}[] | undefined;
        if (Array.isArray(urls) && urls.length > 1) {
          entryUrls = urls.slice(1).map((u) => ({ uri: typeof u === "string" ? u : String(u) }));
        }
        const totpResult = extractTotpSecret(c?.totpUri ?? c?.totp_uri);
        const totpSecret = totpResult?.secret;
        const totpAlgorithm = totpResult?.algorithm;
        const customFields = collectProtonPassCustomFields(item, c);


        if (!url && !username && metadataName) {
          username = metadataName.trim();
        }

        if (!url && !username && !password && customFields.length === 0 && !metadataNote) continue;

        vault.entries.push(
          createEntry({
            url: typeof url === "string" ? url : "",
            username: typeof username === "string" ? username : "",
            password,
            title: metadataName || undefined,
            notes: metadataNote || undefined,
            totpSecret: totpSecret ?? undefined,
            totpAlgorithm: totpAlgorithm ?? undefined,
            folder: "identifiants",
            ...(entryUrls && entryUrls.length > 0 ? { urls: entryUrls } : {}),
            ...(customFields.length > 0 ? { customFields } : {})
          })
        );
      } else if (type === "note") {
        const title = metadataName.trim();
        const note = (typeof content?.note === "string" ? content.note : typeof metadata?.note === "string" ? metadata.note : "").trim();
        const customFields = collectProtonPassCustomFields(item, content);

        if (!title && !note && customFields.length === 0) continue;
        vault.entries.push(
          createEntry({
            url: "",
            username: title,
            password: "",
            title: title || undefined,
            notes: note || undefined,
            folder: "notes",
            ...(customFields.length > 0 ? { customFields } : {})
          })
        );
      } else if (type === "identity") {
        const c = content as Record<string, unknown> | undefined;
        const firstName = String(c?.firstName ?? "").trim();
        const lastName = String(c?.lastName ?? "").trim();
        const fullName =
        [firstName, lastName].filter(Boolean).join(" ") ||
        metadataName.trim();
        const customFields = collectProtonPassCustomFields(item, content);
        if (!fullName && customFields.length === 0) continue;
        const identityData = {
          firstName,
          lastName,
          email: String(c?.email ?? "").trim(),
          phone: String(c?.phoneNumber ?? c?.phone ?? "").trim(),
          address: String(c?.streetAddress ?? c?.address ?? "").trim(),
          postalCode: String(c?.zipOrPostalCode ?? c?.postalCode ?? "").trim(),
          city: String(c?.city ?? "").trim(),
          country: String(c?.countryOrRegion ?? c?.country ?? "").trim()
        };
        vault.entries.push(
          createEntry({
            url: "",
            username: fullName,
            password: "",
            notes: JSON.stringify(identityData),
            folder: "identites",
            ...(customFields.length > 0 ? { customFields } : {})
          })
        );
      } else if (type === "creditcard" || type === "credit_card") {

        const c = content as Record<string, unknown> | undefined;
        const customFields = collectProtonPassCustomFields(item, content);
        const cardNum = String(
          c?.number ?? c?.cardNumber ?? c?.card_number ?? ""
        ).replace(/\D/g, "");
        if (cardNum.length < 13) continue;
        const brand = getCardBrand(cardNum);
        const last4 = getLast4(cardNum);
        const brandLabel = brand ? CARD_BRAND_LABELS[brand] : "Card";
        const holderName = String(
          c?.cardholderName ??
          c?.cardholder_name ??
          c?.name ??
          metadataName ??
          ""
        ).trim();

        const rawExp = String(
          c?.expirationDate ?? c?.expiration_date ?? c?.expiry ?? ""
        );
        let expiry = "";
        if (/^\d{4}-\d{2}$/.test(rawExp)) {

          expiry = rawExp.slice(5, 7) + "/" + rawExp.slice(2, 4);
        } else if (/^\d{2}\/\d{2}$/.test(rawExp)) {
          expiry = rawExp;
        } else if (/^\d{4}$/.test(rawExp)) {
          expiry = rawExp.slice(0, 2) + "/" + rawExp.slice(2, 4);
        }
        const cvv = String(
          c?.verificationNumber ??
          c?.verification_number ??
          c?.cvv ??
          c?.code ??
          ""
        ).trim();
        const pin = String(c?.pin ?? "").trim();
        if (pin && !customFields.some((field) => field.name.toLowerCase() === "pin")) {
          customFields.push({ name: "PIN", value: pin, type: "hidden" });
        }
        vault.entries.push(
          createEntry({
            url: "",
            username: `${brandLabel} •••• ${last4}`,
            password: cardNum,
            title: metadataName || undefined,
            notes: JSON.stringify({
              brand,
              last4,
              expiry,
              cvv,
              cardholderName: holderName
            }),
            notesMasked: true,
            folder: "cartes",
            ...(customFields.length > 0 ? { customFields } : {})
          })
        );
      } else if (type === "custom") {
        const title = metadataName.trim();
        const note = (typeof content?.note === "string" ? content.note : typeof metadata?.note === "string" ? metadata.note : "").trim();
        const customFields = collectProtonPassCustomFields(item, content);
        if (!title && !note && customFields.length === 0) continue;
        vault.entries.push(
          createEntry({
            url: "",
            username: title,
            password: "",
            title: title || undefined,
            notes: note || undefined,
            folder: "notes",
            ...(customFields.length > 0 ? { customFields } : {})
          })
        );
      }
    }
  }

  return vault;
}




const ENVELOPE_FORMAT = "vault-keeper-envelope";
const ENVELOPE_NONCE_LENGTH = 24;

interface PgpEnvelope {
  version: number;
  format: string;
  salt: string;
  nonce: string;
  ciphertext: string;
  commitment: string;
}

/**
 * True when `content` is a VaultKeepR encrypted envelope: the JSON produced by
 * `encryptPgpContent`, tagged with `format: "vault-keeper-envelope"`. Leading
 * whitespace and a UTF-8 BOM are ignored, matching what a paste or a file read
 * can produce. This only classifies the payload; it decrypts nothing, so a torn
 * envelope is still routed here and then fails cleanly in `decryptPgpContent`.
 * Authentic OpenPGP armor and other managers' JSON are never matched.
 */
export function isVaultKeeperEnvelope(content: string | Uint8Array): boolean {
  let text: string;
  if (typeof content === "string") {
    text = content;
  } else {
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(content);
    } catch {
      return false;
    }
  }
  const trimmed = text.replace(/^\uFEFF/, "").trim();
  if (!trimmed.startsWith("{")) return false;
  try {
    const payload = JSON.parse(trimmed) as { format?: unknown } | null;
    return payload?.format === ENVELOPE_FORMAT;
  } catch {
    return false;
  }
}

export async function encryptPgpContent(
plaintext: string,
passphrase: string)
: Promise<string> {
  const salt = generateSaltArgon2();
  const key = deriveKeyFromPasswordArgon2(passphrase, salt);
  const nonce = randomBytes(ENVELOPE_NONCE_LENGTH);
  const chacha = xchacha20poly1305(key, nonce);
  const ciphertext = chacha.encrypt(utf8ToBytes(plaintext));
  const commitment = hmac(sha256, key, ciphertext);
  const envelope: PgpEnvelope = {
    version: 1,
    format: ENVELOPE_FORMAT,
    salt: bytesToHex(salt),
    nonce: bytesToHex(nonce),
    ciphertext: bytesToHex(ciphertext),
    commitment: bytesToHex(commitment)
  };
  return JSON.stringify(envelope);
}

export async function decryptPgpContent(
encryptedContent: string | Uint8Array,
passphrase: string)
: Promise<string> {
  let json: string;
  if (typeof encryptedContent === "string") {
    json = encryptedContent;
  } else {
    json = new TextDecoder().decode(encryptedContent);
  }
  let payload: PgpEnvelope;
  try {
    payload = JSON.parse(json) as PgpEnvelope;
  } catch {
    throw new Error(
      "Format d'enveloppe chiffrée invalide (OpenPGP n'est plus supporté — réexportez depuis VaultKeepR)."
    );
  }
  if (payload?.format !== ENVELOPE_FORMAT || !payload.salt || !payload.nonce || !payload.ciphertext) {
    throw new Error("Format d'enveloppe chiffrée invalide.");
  }
  const salt = hexToBytes(payload.salt);
  const key = deriveKeyFromPasswordArgon2(passphrase, salt);

  const ciphertext = hexToBytes(payload.ciphertext);
  const computed = hmac(sha256, key, ciphertext);
  const stored = hexToBytes(payload.commitment);
  const valid = secureCompare(computed, stored);
  if (!valid) {
    throw new Error("Mot de passe incorrect ou données altérées.");
  }
  const nonce = hexToBytes(payload.nonce);
  const chacha = xchacha20poly1305(key, nonce);
  const plaintext = chacha.decrypt(ciphertext);
  return new TextDecoder().decode(plaintext);
}

export interface PgpImportResult {
  vault: Vault;

  secretKey?: string;
}

export async function importFromPgp(
encryptedContent: string | Uint8Array,
passphrase: string,
vaultKeeperPassword?: string)
: Promise<PgpImportResult> {
  const text = await decryptPgpContent(encryptedContent, passphrase);

  if (isEncryptedExport(text)) {
    if (!vaultKeeperPassword) {
      throw new Error(
        "Export chiffré Vault Keeper détecté. Indiquez le mot de passe maître Vault Keeper."
      );
    }
    const result = await importEncryptedVault(text, vaultKeeperPassword);
    return { vault: result.vault, secretKey: result.secretKey };
  }

  const trimmed = text.trim();
  if (isOnePasswordPif(text)) return { vault: import1PasswordPif(text) };


  if (isLastPassExport(trimmed)) return { vault: importLastPass(trimmed) };
  if (isDashlaneCsv(trimmed)) return { vault: importDashlaneCsv(trimmed) };
  if (isRoboFormExport(trimmed)) return { vault: importRoboForm(trimmed) };
  if (isKeeperCsv(trimmed)) return { vault: importKeeperCsv(trimmed) };
  if (isEnpassCsv(trimmed)) return { vault: importEnpassCsv(trimmed) };

  if (trimmed.startsWith("{")) {


    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed.entries)) {
        const vault = createEmptyVault();
        vault.entries = parsed.entries.map((e: Record<string, unknown>) =>
        createEntry({
          ...e,
          url: e.url ?? "",
          username: e.username ?? "",
          password: e.password ?? ""
        } as Omit<VaultEntry, "id">)
        );
        const secretKey =
        parsed.secretKey && typeof parsed.secretKey === "string" ?
        parsed.secretKey :
        undefined;
        return { vault, secretKey };
      }
    } catch {}

    if (isDashlaneJson(trimmed)) return { vault: importDashlaneJson(trimmed) };
    if (isKeeperJson(trimmed)) return { vault: importKeeperJson(trimmed) };
    if (isEnpassJson(trimmed)) return { vault: importEnpassJson(trimmed) };
    if (isProtonPassExport(text)) return { vault: importProtonPassJson(text) };
    if (isBitwardenJson(text)) return { vault: importBitwardenJson(text) };
    throw new Error(UNRECOGNIZED_IMPORT_FORMAT);
  }
  return { vault: importCsv(text) };
}

export interface ImportVaultTextResult {
  vault: Vault;
  skipped?: SkippedItem[];
}






export async function importVaultText(
content: string | Uint8Array)
: Promise<ImportVaultTextResult> {
  const skipped: SkippedItem[] = [];


  if (content instanceof Uint8Array) {
    if (isOnePassword1Pux(content)) {
      return { vault: import1Pux(content, skipped), skipped };
    }
    throw new Error("Format binaire non reconnu (1PUX attendu).");
  }

  const text = content.trim();


  if (isKeePassXml(text)) {
    return { vault: importKeePassXml(text, skipped), skipped };
  }


  if (isOnePasswordPif(text)) {
    return { vault: import1PasswordPif(text), skipped: [] };
  }



  if (isLastPassExport(text)) {
    return { vault: importLastPass(text), skipped: [] };
  }

  if (isDashlaneCsv(text)) {
    return { vault: importDashlaneCsv(text), skipped: [] };
  }

  if (isRoboFormExport(text)) {
    return { vault: importRoboForm(text), skipped: [] };
  }

  if (isKeeperCsv(text)) {
    return { vault: importKeeperCsv(text), skipped: [] };
  }

  if (isEnpassCsv(text)) {
    return { vault: importEnpassCsv(text), skipped: [] };
  }


  if (text.startsWith("{")) {

    try {
      const parsed = JSON.parse(text);
      if (parsed && Array.isArray(parsed.entries)) {
        const vault = createEmptyVault();
        vault.entries = parsed.entries.map((e: Record<string, unknown>) =>
        createEntry({
          ...e,
          url: e.url ?? "",
          username: e.username ?? "",
          password: e.password ?? ""
        } as Omit<VaultEntry, "id">)
        );
        return { vault, skipped: [] };
      }
    } catch {}


    if (isDashlaneJson(text)) return { vault: importDashlaneJson(text), skipped: [] };
    if (isKeeperJson(text)) return { vault: importKeeperJson(text, skipped), skipped };
    if (isEnpassJson(text)) return { vault: importEnpassJson(text), skipped: [] };

    if (isProtonPassExport(text)) return { vault: importProtonPassJson(text), skipped: [] };
    if (isBitwardenJson(text)) return { vault: importBitwardenJson(text), skipped: [] };
    throw new Error(UNRECOGNIZED_IMPORT_FORMAT);
  }


  return { vault: importCsv(text), skipped: [] };
}