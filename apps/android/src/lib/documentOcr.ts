










import { logger } from "@vaultkeepr/logger";
import type { DocumentOcrData, SecureDocumentType } from "@vaultkeepr/core";



interface Frame {
  width: number;
  height: number;
  top: number;
  left: number;
}

interface TextElement {
  text: string;
  frame?: Frame;
}

interface TextLine {
  text: string;
  frame?: Frame;
  elements: TextElement[];
}

interface TextBlock {
  text: string;
  frame?: Frame;
  lines: TextLine[];
}

interface TextRecognitionResult {
  text: string;
  blocks: TextBlock[];
}



async function recognizeBlocks(
imageUri: string)
: Promise<TextRecognitionResult | null> {
  try {



    const { NativeModules } = await import("react-native");
    const nativeOcr = NativeModules.OcrNative;

    if (nativeOcr?.recognizeDocument) {
      logger.debug("[OCR] Using native OcrNative module");
      return await nativeOcr.recognizeDocument(imageUri);
    }

    logger.debug("[OCR] OcrNative not found, falling back to ML Kit");
    return recognizeFallback(imageUri);
  } catch (e) {
    logger.warn("[OCR] Native module failed, falling back:", e);
    return recognizeFallback(imageUri);
  }
}



async function recognizeFallback(
imageUri: string)
: Promise<TextRecognitionResult | null> {
  try {
    const TextRecognition = await import(
      "@react-native-ml-kit/text-recognition"
    ).catch(() => null);

    if (!TextRecognition?.default) {
      logger.debug("[OCR] ML Kit not installed");
      return null;
    }

    return await TextRecognition.default.recognize(imageUri);
  } catch (e) {
    logger.warn("[OCR] Fallback failed:", e);
    return null;
  }
}









interface VisualRow {
  text: string;
  top: number;
  left: number;
  bottom: number;
  cy: number;











  kind: string;
}


const NOISE = new Set([
"REPUBLIQUE", "RÉPUBLIQUE", "FRANCAISE", "FRANÇAISE", "FRANCE",
"CARTE", "NATIONALE", "IDENTITE", "IDENTITÉ", "IDENTITY", "CARD",
"PASSPORT", "PASSEPORT", "PERMIS", "CONDUIRE", "MINISTERE",
"INTERIEUR", "CERFA", "SPECIMEN", "TYPE", "HOMMES"]
);

function classifyRow(text: string): string {
  const u = text.toUpperCase();


  if (/NOM\s*D['']?\s*USAGE|ALTERNATE/i.test(u)) return "label-usage";
  if (/\bNOM\b|\bSURNAME\b|\bSUNAME\b|SUMAME|SURNAM|FAMILY\s*NAME|FAMILIENNAME|APELLIDOS?|\bCOGNOME\b|NAAM|ACHTERNAAM/i.test(u) && !/PR[EÉ]NOM/i.test(u)) return "label-surname";
  if (/PR[EÉ]NOM|\bGIVEN\b|FORENAME|FIRST\s*NAME|\bNAMES?\b|\bNAM\b|VORNAME|\bNOMBRE\b|\bNOME\b|VOORNAMEN|GIVEN\s*NAMES?/i.test(u)) return "label-given";
  if (/N[°º]?\s*(DU\s*)?DOCUMENT|DOCUMENT\s*N[°º]?|PERSONAL\s*N[°º]?|PERSO\s*N[°º]?|IDENTITY\s*N[°º]?|[IL1]DEN.*?NUM|ID\s*N[°º]?|IDCARD\s*N[°º]?/i.test(u)) return "label-docnum";
  if (/DATE\s*D['']?\s*EXPIR|\bEXPIR|VALID\s*UNTIL|GÜLTIG|VALIDEZ|SCADENZA|VERLOOPDATUM/i.test(u)) return "label-expiry";
  if (/DATE\s*DE?\s*NAISS|DATE\s*OF\s*BIRTH|BORN|GEBURTSDATUM|FECHA\s*NAC|DATA\s*NASC|GEBOORTEDATUM/i.test(u)) return "label-birth";
  if (/NATIONALIT[EÉ]|\bNATIONALITY\b|STAATSANGEH|NATIONALIDAD|NAZIONALIT|NATIONALITEIT/i.test(u)) return "label-nat";
  if (/\bSEXE?\b|\bSEXC?\b|\bGESCHLECHT\b|\bSEXO\b/i.test(u)) return "label-sex";
  if (/LIEU\s*DE\s*NAISS|PLACE\s*OF\s*BIRTH|GEBURTSORT|LUGAR\s*NAC|LUOGO\s*NASC/i.test(u)) return "label-birthplace";
  if (/SIGNATURE/i.test(u)) return "label-signature";
  if (/DATE\s*OF\s*ISSUE|DATE\s*DE?\s*(DELIV|ISSU)|AUSSTELLUNGSDATUM/i.test(u)) return "label-issue";


  if (u.includes("CERFA")) return "noise";
  if (u.includes("SPECIMEN")) return "noise";
  if (u.includes("HOMMES") || u.includes("NAISSENT") || u.includes("DEMEUREM")) return "noise";
  if (u.includes("REPUBLIQUE") || u.includes("RÉPUBLIQUE")) return "noise";
  if (u.includes("CARTE NATIONALE") || u.includes("CARTENATIONALE")) return "noise";
  if (u.includes("IDENTITY CARD") || u.includes("IDENTITYCARD")) return "noise";
  if (u.includes("NATIONAL IDENTITY")) return "noise";
  if (u.includes("POLITIQUE") || u.includes("CONSERVATION")) return "noise";
  if (u.includes("PRINCIPE") || u.includes("DEFENDU")) return "noise";
  if (u.includes("FONDLES") || u.includes("UTILITE")) return "noise";
  if (u.includes("UNITED KINGDOM") || u.includes("GREAT BRITAIN")) return "noise";


  const words = u.split(/\s+/).filter((w) => w.length > 1);
  if (words.length > 0 && words.every((w) => NOISE.has(w))) return "noise";

  return "value";
}






const REF_HEIGHT = 10_000;





function buildVisualRows(blocks: TextBlock[]): VisualRow[] {
  const rows: VisualRow[] = [];

  for (const block of blocks) {
    for (const line of block.lines) {
      const text = line.text.trim();
      if (!text || text.length < 2) continue;

      const f = line.frame;

      const rawTop = f?.top ?? 0;
      const rawHeight = f?.height ?? 0.02;


      const scale = rawTop <= 1 && rawHeight <= 1 ? REF_HEIGHT : 1;

      const top = rawTop * scale;
      const height = rawHeight * scale;
      const left = (f?.left ?? 0) * scale;

      rows.push({
        text,
        top,
        left,
        bottom: top + height,
        cy: top + height / 2,
        kind: classifyRow(text)
      });
    }
  }


  rows.sort((a, b) => {
    if (Math.abs(a.top - b.top) < REF_HEIGHT * 0.02) {
      return a.left - b.left;
    }
    return a.top - b.top;
  });
  return rows;
}





function getValueBelow(
rows: VisualRow[],
labelKind: string,
validate?: (text: string) => boolean)
: VisualRow | undefined {
  for (let i = 0; i < rows.length; i++) {
    if (rows[i].kind !== labelKind) continue;

    const label = rows[i];
    const labelHeight = label.bottom - label.top;
    const maxGap = labelHeight * 4;

    for (let j = i + 1; j < rows.length; j++) {
      const candidate = rows[j];
      const gap = candidate.top - label.bottom;

      if (gap > maxGap) break;
      if (candidate.kind !== "value") continue;

      const clean = candidate.text.replace(/[\-\u2013\u2014\s]/g, "");
      if (clean.length < 2) continue;


      if (validate && !validate(candidate.text)) continue;

      return candidate;
    }
  }
  return undefined;
}


const SENTENCE_WORDS = new Set([
"ET", "SOUS", "LA", "LE", "LES", "DE", "DES", "DU", "SUR",
"POUR", "EST", "PAR", "EN", "MENT", "CON", "ETRE", "QUE",
"TOUT", "TOUTES", "SONT", "DANS"]
);


function isNameLike(text: string): boolean {
  const u = text.toUpperCase().replace(/^[\d\s]+/, "").trim();
  if (u.length < 2) return false;

  const words = u.split(/[\s,]+/).filter((w) => w.length > 0);
  const sentenceCount = words.filter((w) => SENTENCE_WORDS.has(w)).length;
  if (words.length >= 3 && sentenceCount / words.length > 0.3) return false;

  if (!/[a-zA-Z\u00C0-\u024F]{3,}/.test(text)) return false;

  return true;
}


function hasDate(text: string): boolean {
  return /\d{2}\s*[\/\-\.\s]?\s*\d{2}\s*[\/\-\.\s]?\s*\d{4}/.test(text);
}

const MONTH_MAP: Record<string, string> = {
  JAN: "01", FEB: "02", MAR: "03", APR: "04", MAY: "05", JUN: "06",
  JUL: "07", AUG: "08", SEP: "09", OCT: "10", NOV: "11", DEC: "12",
  FEV: "02", AVR: "04", MAI: "05", JUI: "06", AOU: "08"
};






function extractDate(text: string): string | undefined {

  const m1 = text.match(/(\d{2})\s*[/\-\.\s]\s*(\d{2})\s*[/\-\.\s]\s*(\d{4})/);
  if (m1 && isValidDate(m1[1], m1[2], m1[3])) return `${m1[1]}/${m1[2]}/${m1[3]}`;


  const m2 = text.match(/(\d{2})\s*(\d{2})(\d{4})/);
  if (m2 && isValidDate(m2[1], m2[2], m2[3])) return `${m2[1]}/${m2[2]}/${m2[3]}`;


  const m3 = text.match(/(\d{2})\s*([A-Za-z]{3,4})\s*(\d{4})/);
  if (m3) {
    const mmStr = MONTH_MAP[m3[2].toUpperCase().substring(0, 3)];
    if (mmStr && isValidDate(m3[1], mmStr, m3[3])) {
      return `${m3[1]}/${mmStr}/${m3[3]}`;
    }
  }

  return undefined;
}


function isValidDate(dd: string, mm: string, yyyy: string): boolean {
  const d = parseInt(dd, 10);
  const m = parseInt(mm, 10);
  const y = parseInt(yyyy, 10);
  return d >= 1 && d <= 31 && m >= 1 && m <= 12 && y >= 1900 && y <= 2100;
}





function formatName(raw: string): string {
  return raw.
  replace(/^[\d\s]+/, "").
  replace(/[/\|]/g, "").
  trim().
  normalize("NFD").
  replace(/[\u0300-\u036f]/g, "").
  toLowerCase().
  replace(/(^|[\s\-,])(\w)/g, (_, sep, c) => sep + c.toUpperCase());
}




function spatialExtract(blocks: TextBlock[]): DocumentOcrData | null {
  const rows = buildVisualRows(blocks);

  logger.debug("[OCR] ── Visual Rows ──");
  for (const r of rows) {
    logger.debug(`[OCR]   [${r.kind.padEnd(16)}] y=${Math.round(r.top).toString().padStart(4)} "${r.text}"`);
  }



  const euDrivingLicence = extractEUDrivingLicence(rows);
  if (euDrivingLicence) {
    logger.debug(`[OCR] 🇪🇺 EU/UK Driving Licence detected!`);
    return euDrivingLicence;
  }


  let surname: string | undefined;
  const surnameVal = getValueBelow(rows, "label-surname", isNameLike);
  if (surnameVal) {
    surname = formatName(surnameVal.text);
    logger.debug(`[OCR] Surname (label) → "${surname}"`);
  }


  let givenNames: string | undefined;
  const givenVal = getValueBelow(rows, "label-given", isNameLike);
  if (givenVal) {
    givenNames = formatName(givenVal.text);
    logger.debug(`[OCR] Given names (label) → "${givenNames}"`);
  }


  if (!surname && givenVal) {
    const givenIdx = rows.indexOf(givenVal);

    const givenLabelIdx = rows.findIndex((r) => r.kind === "label-given");
    if (givenLabelIdx >= 0) {
      for (let k = givenLabelIdx - 1; k >= 0; k--) {
        const cand = rows[k];

        if (cand.kind !== "value") continue;
        const stripped = cand.text.replace(/[\s\-']/g, "");
        if (stripped.length < 2) continue;

        if (/^[A-Z\u00C0-\u00DC]{2,}$/.test(stripped) && isNameLike(cand.text)) {
          surname = formatName(cand.text);
          logger.debug(`[OCR] Surname (fallback above given) → "${surname}"`);
          break;
        }
      }
    }
  }


  let fullName: string | undefined;
  if (surname && givenNames) {
    fullName = `${surname} ${givenNames}`;
  } else if (surname) {
    fullName = surname;
  } else if (givenNames) {
    fullName = givenNames;
  }


  let documentNumber: string | undefined;
  {
    const docLabelIdx = rows.findIndex((r) => r.kind === "label-docnum");
    if (docLabelIdx >= 0) {
      const label = rows[docLabelIdx];
      const labelH = label.bottom - label.top;
      const maxGap = labelH * 8;

      for (let j = docLabelIdx + 1; j < rows.length; j++) {
        const cand = rows[j];
        if (cand.top - label.bottom > maxGap) break;
        if (cand.kind !== "value") continue;

        const tokens = cand.text.split(/\s+/);
        for (const tok of tokens) {
          const clean = tok.replace(/[^\w]/g, "");

          const isMixed = clean.length >= 6 && /[A-Z]/i.test(clean) && /\d/.test(clean);
          const isPureNum = /^\d{8,10}$/.test(clean);
          if (isMixed || isPureNum) {
            documentNumber = clean.toUpperCase();
            break;
          }
        }
        if (documentNumber) break;
      }
    }



    if (!documentNumber) {
      const topThreshold = (rows[rows.length - 1]?.top ?? 0) * 0.30;
      for (const r of rows) {
        if (r.top > topThreshold) break;
        if (r.kind !== "value") continue;
        const tokens = r.text.split(/\s+/);
        for (const tok of tokens) {
          const clean = tok.replace(/[^\w]/g, "");
          const isMixed = clean.length >= 6 && /[A-Z]/i.test(clean) && /\d/.test(clean);
          const isPureNum = /^\d{8,10}$/.test(clean);
          if (isMixed || isPureNum) {
            documentNumber = clean.toUpperCase();
            logger.debug(`[OCR] Doc number (fallback top) → "${documentNumber}"`);
            break;
          }
        }
        if (documentNumber) break;
      }
    }
    logger.debug(`[OCR] Doc number → "${documentNumber}"`);
  }



  let expiryDate: string | undefined;
  const expiryVal = getValueBelow(rows, "label-expiry", hasDate);
  if (expiryVal) {
    expiryDate = extractDate(expiryVal.text);
    logger.debug(`[OCR] Expiry → "${expiryDate}"`);
  }


  let birthDate: string | undefined;
  const birthVal = getValueBelow(rows, "label-birth", hasDate);
  if (birthVal) {
    birthDate = extractDate(birthVal.text);
    logger.debug(`[OCR] Birth → "${birthDate}"`);
  }


  let nationality: string | undefined;
  const natVal = getValueBelow(rows, "label-nat");
  if (natVal) {
    const u = natVal.text.toUpperCase();
    if (/FRA/.test(u) || /FRAN[CÇ]AIS/i.test(u)) {
      nationality = "Française";
    } else {
      nationality = natVal.text;
    }
  }




  if (!fullName) {
    const docHeight = rows[rows.length - 1]?.top ?? 0;
    const nameZoneStart = docHeight * 0.15;
    const nameZoneEnd = docHeight * 0.45;
    const nameParts: string[] = [];

    for (const r of rows) {
      if (r.top < nameZoneStart || r.top > nameZoneEnd) continue;
      if (r.kind !== "value") continue;
      if (isNameLike(r.text) && !/\d/.test(r.text)) {
        nameParts.push(formatName(r.text));
      }
    }

    if (nameParts.length > 0) {

      surname = surname || nameParts[0];
      givenNames = givenNames || (nameParts.length > 1 ? nameParts.slice(1).join(", ") : undefined);
      fullName = nameParts.join(" ");
      logger.debug(`[OCR] Name (fallback position) → "${fullName}"`);
    }
  }


  if (!expiryDate || !birthDate) {
    const allDates: {date: string;top: number;}[] = [];
    for (const r of rows) {
      if (r.kind !== "value") continue;
      const d = extractDate(r.text);
      if (d) allDates.push({ date: d, top: r.top });
    }

    if (allDates.length > 0) {

      const now = Date.now();
      for (const entry of allDates) {
        const parts = entry.date.split("/").map(Number);
        if (parts.length !== 3) continue;
        const ts = new Date(parts[2], parts[1] - 1, parts[0]).getTime();


        if (!birthDate && ts < now && now - ts > 12 * 365 * 86400000) {
          birthDate = entry.date;
        }

        if (!expiryDate && (ts > now || now - ts <= 10 * 365 * 86400000)) {
          expiryDate = entry.date;
        }
      }
      logger.debug(`[OCR] Dates (fallback) → birth: "${birthDate}", expiry: "${expiryDate}"`);
    }
  }


  if (!nationality) {
    for (const r of rows) {
      if (/\bFRA\b/.test(r.text.toUpperCase())) {
        nationality = "Française";
        break;
      }
    }
  }


  if (fullName || documentNumber || expiryDate) {
    return { fullName, documentNumber, expiryDate, birthDate, nationality };
  }

  return null;
}





function cleanMrzLine(line: string): string {
  return line.replace(/\s+/g, "").replace(/[«»]/g, "<").toUpperCase();
}

function isMrzLike(line: string): boolean {
  const c = cleanMrzLine(line);
  return c.length >= 25 && /^[A-Z0-9<]{25,50}$/.test(c);
}

function parseMrzName(field: string): string {
  const parts = field.split("<<").filter(Boolean);
  const fmt = (p: string) =>
  p.replace(/</g, " ").trim().toLowerCase().
  split(/\s+/).
  map((w) => w.charAt(0).toUpperCase() + w.slice(1)).
  join(" ");
  const sn = fmt(parts[0] || "");
  const gn = fmt(parts.slice(1).join("<<"));
  return gn ? `${sn} ${gn}` : sn;
}

function parseMrzDate(yymmdd: string): string | undefined {
  if (!/^\d{6}$/.test(yymmdd)) return undefined;
  const yy = parseInt(yymmdd.slice(0, 2), 10);
  const yyyy = yy < 50 ? 2000 + yy : 1900 + yy;
  return `${yymmdd.slice(4, 6)}/${yymmdd.slice(2, 4)}/${yyyy}`;
}

function natFromCode(code: string): string | undefined {
  const m: Record<string, string> = {
    FRA: "Française", DEU: "Allemande", GBR: "Britannique",
    USA: "Américaine", ESP: "Espagnole", ITA: "Italienne",
    BEL: "Belge", CHE: "Suisse", MAR: "Marocaine",
    DZA: "Algérienne", TUN: "Tunisienne"
  };
  return m[code] || (code.length === 3 ? code : undefined);
}

function tryParseMRZ(rawText: string): DocumentOcrData | null {
  const lines = rawText.split("\n").map((l) => l.trim());
  const mrz = lines.filter(isMrzLike);

  if (mrz.length >= 3) {
    const [l1, l2, l3] = mrz.slice(-3).map(cleanMrzLine);
    if (l1.length >= 28 && l2.length >= 28 && l3.length >= 28 && /^I/.test(l1)) {
      return {
        fullName: parseMrzName(l3.replace(/<{2,}$/, "")) || undefined,
        documentNumber: l1.slice(5, 14).replace(/</g, "").trim() || undefined,
        birthDate: parseMrzDate(l2.slice(0, 6)),
        expiryDate: parseMrzDate(l2.slice(8, 14)),
        nationality: natFromCode(l2.slice(15, 18).replace(/</g, ""))
      };
    }
  }

  if (mrz.length >= 2) {
    const [l1, l2] = mrz.slice(-2).map(cleanMrzLine);
    if (l1.length >= 42 && l2.length >= 42 && /^P/.test(l1)) {
      return {
        fullName: parseMrzName(l1.slice(5).replace(/<{2,}$/, "")) || undefined,
        documentNumber: l2.slice(0, 9).replace(/</g, "").trim() || undefined,
        birthDate: parseMrzDate(l2.slice(13, 19)),
        expiryDate: parseMrzDate(l2.slice(21, 27)),
        nationality: natFromCode(l2.slice(10, 13).replace(/</g, ""))
      };
    }
  }

  return null;
}





export async function analyzeDocument(
imageUri: string,
docType: SecureDocumentType)
: Promise<DocumentOcrData | null> {
  const result = await recognizeBlocks(imageUri);
  if (!result) return null;

  const rawText = result.text;
  logger.debug("[OCR] Blocks:", result.blocks.length, "| Raw length:", rawText.length);


  if (docType === "rib") {
    logger.debug("[OCR] Mode spécifique: RIB / IBAN");
    const rows = buildVisualRows(result.blocks);
    const text = rows.map((r) => r.text).join(" ").toUpperCase();


    const IBAN_LENGTHS: Record<string, number> = {
      AL: 28, AD: 24, AT: 20, AZ: 28, BH: 22, BY: 28, BE: 16, BA: 20, BR: 29, BG: 22,
      BI: 16, CR: 22, HR: 21, CY: 28, CZ: 24, DK: 18, DO: 28, EG: 29, SV: 28, EE: 20,
      FO: 18, FI: 18, FR: 27, GE: 22, DE: 22, GI: 23, GB: 22, GR: 27, GL: 18, GT: 28,
      VA: 22, HU: 28, IS: 26, IQ: 23, IE: 22, IL: 23, IT: 27, JO: 30, KZ: 20, XK: 20,
      KW: 30, LV: 21, LB: 28, LI: 21, LT: 20, LU: 20, MK: 19, MT: 31, MR: 27, MU: 30,
      MD: 24, MC: 27, MN: 20, ME: 22, NL: 18, NI: 28, NO: 15, PK: 24, PS: 29, PL: 28,
      PT: 25, QA: 29, RO: 24, LC: 32, SM: 27, ST: 25, SA: 24, RS: 22, SC: 31, SK: 24,
      SI: 19, ES: 24, SD: 18, SE: 24, CH: 21, TL: 23, TN: 24, TR: 26, UA: 29, AE: 23, VG: 24
    };

    const clean = text.replace(/[^A-Z0-9]/g, '');
    const validCountries = Object.keys(IBAN_LENGTHS).join("|");
    const regex = new RegExp(`(${validCountries})\\d{2}`, 'g');

    let match;
    let foundIban: string | undefined;
    while ((match = regex.exec(clean)) !== null) {
      const countryCode = match[1];
      const strictLength = IBAN_LENGTHS[countryCode];

      const startIndex = match.index;
      if (clean.length >= startIndex + strictLength) {

        foundIban = clean.substring(startIndex, startIndex + strictLength);
        break;
      }
    }

    if (foundIban) {
      logger.debug(`[OCR] IBAN valide (Longueur ${foundIban.length}) détecté : ${foundIban}`);
      return { documentNumber: foundIban, rawText };
    }

    return { rawText };
  }


  const mrz = tryParseMRZ(rawText);
  if (mrz && (mrz.fullName || mrz.documentNumber)) {
    logger.debug("[OCR] MRZ success");
    return { ...mrz, rawText };
  }


  const spatial = spatialExtract(result.blocks);
  if (spatial) {
    logger.debug("[OCR] Spatial success");
    return { ...spatial, rawText };
  }


  logger.debug("[OCR] Fallback dates only");
  const dates: string[] = [];
  const dateRe = /(\d{2})\s*[\/\-\.\s]\s*(\d{2})\s*[\/\-\.\s]\s*(\d{4})/g;
  let dm;
  while ((dm = dateRe.exec(rawText)) !== null) {
    dates.push(`${dm[1]}/${dm[2]}/${dm[3]}`);
  }

  let birthDate: string | undefined;
  let expiryDate: string | undefined;
  const now = Date.now();
  for (const d of dates) {
    const [dd, mm, yyyy] = d.split("/").map(Number);
    const ts = new Date(yyyy, mm - 1, dd).getTime();
    if (!birthDate && ts < now && now - ts > 5 * 365 * 86400000) birthDate = d;
    if (!expiryDate && (ts > now || now - ts < 2 * 365 * 86400000)) expiryDate = d;
  }

  return { expiryDate, birthDate, rawText };
}





function extractEUDrivingLicence(rows: VisualRow[]): DocumentOcrData | null {
  let surname: string | undefined;
  let givenNames: string | undefined;
  let birthDate: string | undefined;
  let expiryDate: string | undefined;
  let documentNumber: string | undefined;

  for (const r of rows) {
    const text = r.text.trim();

    const m1 = text.match(/^1\.\s+(.*)/);
    if (m1 && !surname) surname = formatName(m1[1]);


    const m2 = text.match(/^2\.\s+(.*)/);
    if (m2 && !givenNames) givenNames = formatName(m2[1]);


    const m3 = text.match(/^3\.\s+(.*)/);
    if (m3 && !birthDate) {
      const date = extractDate(m3[1]);
      if (date) birthDate = date;
    }


    const m4b = text.match(/^4b\.\s+(.*)/);
    if (m4b && !expiryDate) {
      const date = extractDate(m4b[1]);
      if (date) expiryDate = date;
    }


    const m5 = text.match(/^5\.\s+(.*)/);
    if (m5 && !documentNumber) {
      documentNumber = m5[1].split(/\s+/)[0].replace(/[^\w]/g, "").toUpperCase();
    }
  }


  let score = 0;
  if (surname) score++;
  if (givenNames) score++;
  if (birthDate) score++;
  if (expiryDate) score++;
  if (documentNumber) score++;


  if (score >= 3) {
    let fullName: string | undefined;
    if (surname && givenNames) fullName = `${givenNames} ${surname}`;else
    fullName = givenNames || surname;

    return { fullName, documentNumber, expiryDate, birthDate };
  }

  return null;
}