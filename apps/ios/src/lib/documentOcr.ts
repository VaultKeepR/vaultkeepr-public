












import { logger } from "@vaultkeepr/logger";
import { DocumentOcrData, SecureDocumentType, parseMRZ } from "@vaultkeepr/core";







async function recognizeText(imageUri: string): Promise<string | null> {
  logger.debug("[OCR] recognizeText called with:", imageUri);
  try {
    const OcrNative = await import("@vaultkeepr/ocr-native");
    logger.debug("[OCR] import OK. isOcrNativeAvailable =", OcrNative.isOcrNativeAvailable());
    if (!OcrNative.isOcrNativeAvailable()) {
      logger.debug("[OCR] Native module not available, skipping OCR");
      return null;
    }

    logger.debug("[OCR] Calling recognizeDocument...");
    const result = await OcrNative.recognizeDocument(imageUri);
    logger.debug("[OCR] Result text length:", result?.text?.length ?? 0);
    logger.debug("[OCR] Result text (first 200 chars):", result?.text?.substring(0, 200));
    return result?.text || null;
  } catch (e) {
    logger.warn("[OCR] Text recognition failed:", e);
    return null;
  }
}




const DATE_PATTERNS = [
/(\d{2})[\s\/\-\.](\d{2})[\s\/\-\.](\d{4})/g,
/(\d{4})[\s\/\-\.](\d{2})[\s\/\-\.](\d{2})/g,
/(\d{2})\s(\d{2})(\d{4})/g,
/(\d{2})[\.\/\-](\d{2})[\.\/\-](\d{2})\b/g];



const FRENCH_CNI_PATTERN = /\b(\d{12})\b/;
const FRENCH_NEW_CNI_PATTERN = /\b([A-Z]{1,2}\d{2}[A-Z0-9]{3,5}\d{0,2})\b/;
const FRENCH_PASSPORT_PATTERN = /\b(\d{2}[A-Z]{2}\d{5})\b/;
const GENERIC_DOC_NUMBER = /\b([A-Z0-9]{6,15})\b/;


const NAME_KEYWORDS_FR = [
"NOM",
"SURNAME",
"PRENOM",
"GIVEN",
"NAME",
"PRÉNOM"];



const NOISE_WORDS = new Set([
"REPUBLIQUE",
"FRANÇAISE",
"FRANCAISE",
"FRANCE",
"PASSPORT",
"PASSEPORT",
"CARTE",
"NATIONALE",
"IDENTITE",
"IDENTITÉ",
"PERMIS",
"CONDUIRE",
"NOM",
"SURNAME",
"PRENOM",
"PRÉNOM",
"GIVEN",
"NAME",
"NAMES",
"DATE",
"BIRTH",
"NAISSANCE",
"EXPIRY",
"EXPIRATION",
"NATIONALITY",
"NATIONALITE",
"NATIONALITÉ",
"SEX",
"SEXE",
"TYPE",
"CODE",
"VALID",
"UNTIL",
"DOCUMENT",
"NUMBER",
"NUMÉRO",
"NUMERO"]
);




function extractDates(text: string): string[] {
  const dates: string[] = [];
  for (const pattern of DATE_PATTERNS) {
    const regex = new RegExp(pattern.source, pattern.flags);
    let match;
    while ((match = regex.exec(text)) !== null) {

      const raw = match[0];
      const parts = raw.split(/[\s\/\-\.]+/).map(Number);
      if (parts.length === 3) {
        const day = parts[0] <= 31 ? parts[0] : parts[2];
        const month = parts[1];
        if (day >= 1 && day <= 31 && month >= 1 && month <= 12) {
          dates.push(raw);
        }
      }
    }
  }
  return [...new Set(dates)];
}







function extractFullName(lines: string[]): string | undefined {
  let surname: string | undefined;
  let givenNames: string | undefined;


  const LABEL_WORDS = ["PRÉNOM", "PRENOM", "SEXE", "DATE", "LIEU", "NATIONALITY", "NATIONALITÉ", "NAISSANCE", "EXPIR", "SIGNATURE", "GIVEN", "BIRTH", "PLACE"];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    const upper = line.toUpperCase();


    if (!surname) {


      const nomInlineMatch = line.match(/^Nom\s*\W?\s*([A-ZÉÈÊËÀÂÙÛÎÏÔÖÇ][A-ZÉÈÊËÀÂÙÛÎÏÔÖÇa-zéèêëàâùûîïôöç\-'\s]{1,30})/i);
      if (nomInlineMatch) {
        let candidate = nomInlineMatch[1].trim();

        candidate = candidate.replace(/\s*(Pr[eé]nom|Sexe|Date|Lieu).*$/i, "").trim();
        if (candidate.length > 1 && !NOISE_WORDS.has(candidate.toUpperCase()) && !LABEL_WORDS.some((lw) => candidate.toUpperCase().includes(lw))) {
          surname = candidate;
          continue;
        }
      }


      if (upper.includes("NOM") && !upper.includes("PRÉNOM") && !upper.includes("PRENOM")) {

        const afterLabel = line.match(/(?:NOM|Nom)\s*(?:[:\/\.;]\s*(?:Surname)?\s*[:\/\.;]?\s*)([A-ZÉÈÊËÀÂÙÛÎÏÔÖÇ][A-ZÉÈÊËÀÂÙÛÎÏÔÖÇa-zéèêëàâùûîïôöç\-'\s]+)/i);
        if (afterLabel) {
          const val = afterLabel[1].trim();
          if (val.length > 1 && !NOISE_WORDS.has(val.toUpperCase()) && !LABEL_WORDS.some((lw) => val.toUpperCase().includes(lw))) {
            surname = val;
            continue;
          }
        }


        if (i + 1 < lines.length) {
          const nextLine = lines[i + 1].trim();
          const nextUpper = nextLine.toUpperCase();
          if (nextLine.length > 1 && !NOISE_WORDS.has(nextUpper) && !/\d/.test(nextLine) && !LABEL_WORDS.some((lw) => nextUpper.includes(lw))) {
            surname = nextLine;
          }
        }
      }
    }


    if (!givenNames) {

      const prenomInlineMatch = line.match(/[Pp]r[eé]nom(?:\(s\))?\s*[:.]?\s*[:.]?\s*(.+)/i);
      if (prenomInlineMatch) {
        const rawPrenom = prenomInlineMatch[1].trim();
        if (rawPrenom.length > 1) {

          givenNames = rawPrenom.split(",")[0].trim();
          continue;
        }
      }


      if (upper.includes("PRÉNOM") || upper.includes("PRENOM") || upper.includes("GIVEN")) {
        if (i + 1 < lines.length) {
          const nextLine = lines[i + 1].trim();
          if (nextLine.length > 1 && !NOISE_WORDS.has(nextLine.toUpperCase()) && !/\d/.test(nextLine)) {
            givenNames = nextLine.split(",")[0].trim();
          }
        }
      }
    }
  }


  if (surname && givenNames) {
    return formatName(`${givenNames} ${surname}`);
  }
  if (surname) {
    return formatName(surname);
  }
  if (givenNames) {
    return formatName(givenNames);
  }


  for (const line of lines) {
    const trimmed = line.trim();
    if (
    trimmed.length > 3 &&
    /^[A-ZÉÈÊËÀÂÙÛÎÏÔÖÇ\s\-']+$/.test(trimmed) &&
    !NOISE_WORDS.has(trimmed) &&
    trimmed.split(" ").length >= 2)
    {
      return formatName(trimmed);
    }
  }

  return undefined;
}

function formatName(raw: string): string {
  return raw.
  toLowerCase().
  split(/[\s\-]+/).
  map((w) => w.charAt(0).toUpperCase() + w.slice(1)).
  join(" ");
}




function extractDocumentNumber(
text: string,
docType: SecureDocumentType)
: string | undefined {


  const lines = text.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const upper = lines[i].toUpperCase();
    if (upper.includes("DOCUMENT") && (upper.includes("V°") || upper.includes("N°") || upper.includes("NO") || upper.includes("VO"))) {

      if (i + 1 < lines.length) {
        const nextLine = lines[i + 1].trim();

        if (/[A-Z]/.test(nextLine) && /\d/.test(nextLine) && nextLine.length >= 6) {
          return nextLine;
        }
      }
    }
  }

  if (docType === "cni") {

    const match = text.match(FRENCH_CNI_PATTERN);
    if (match) return match[1];

    const newMatch = text.match(FRENCH_NEW_CNI_PATTERN);
    if (newMatch) return newMatch[1];
  }
  if (docType === "passport") {
    const match = text.match(FRENCH_PASSPORT_PATTERN);
    if (match) return match[1];
  }

  const match = text.match(GENERIC_DOC_NUMBER);
  return match?.[1];
}






function classifyDates(dates: string[]): {
  birthDate?: string;
  expiryDate?: string;
} {
  if (dates.length === 0) return {};
  if (dates.length === 1) return { expiryDate: dates[0] };


  const parsed = dates.map((d) => {
    const parts = d.split(/[\s\/\-\.]+/);
    if (parts.length !== 3) return { raw: d, ts: 0 };
    let [a, b, c] = parts.map(Number);

    let year = a > 31 ? a : c;
    const month = a > 31 ? b : b;
    const day = a > 31 ? c : a;

    if (year < 100) {
      year = year > 50 ? 1900 + year : 2000 + year;
    }
    return { raw: d, ts: new Date(year, month - 1, day).getTime() };
  });

  parsed.sort((a, b) => a.ts - b.ts);

  const now = Date.now();
  const birthCandidate = parsed.find((d) => d.ts < now && now - d.ts > 5 * 365 * 86400000);


  const expiryCandidate = parsed.find((d) => d.ts > now || now - d.ts < 2 * 365 * 86400000);

  return {
    birthDate: birthCandidate?.raw,

    expiryDate: expiryCandidate?.raw
  };
}










export async function analyzeDocument(
imageUri: string,
docType: SecureDocumentType)
: Promise<DocumentOcrData | null> {
  const rawText = await recognizeText(imageUri);
  if (!rawText) return null;

  const lines = rawText.split("\n").filter((l) => l.trim().length > 0);
  logger.debug("[OCR-Parse] lines:", lines);

  const dates = extractDates(rawText);
  logger.debug("[OCR-Parse] dates found:", dates);

  const { birthDate, expiryDate } = classifyDates(dates);
  logger.debug("[OCR-Parse] birthDate:", birthDate, "expiryDate:", expiryDate);

  const fullName = extractFullName(lines);
  logger.debug("[OCR-Parse] fullName:", fullName);

  const documentNumber = extractDocumentNumber(rawText, docType);
  logger.debug("[OCR-Parse] documentNumber:", documentNumber);


  let nationality: string | undefined;
  const natMatch = rawText.match(/FRAN[CÇ]AIS|FRENCH|FRA\b/i);
  if (natMatch) nationality = "Française";
  logger.debug("[OCR-Parse] nationality:", nationality);



  const mrzResult = parseMRZ(lines);
  if (mrzResult) {


    if (typeof __DEV__ !== "undefined" && __DEV__) {
      logger.debug("[OCR-Parse] MRZ Detected and Valid! Result: <redacted: PII>");
    }
    return {
      fullName: mrzResult.fullName,
      documentNumber: mrzResult.documentNumber,
      expiryDate: mrzResult.expiryDate || expiryDate,
      birthDate: mrzResult.birthDate || birthDate,
      nationality: mrzResult.nationality === "FRA" ? "Française" : mrzResult.nationality,
      rawText
    };
  }

  return {
    fullName,
    documentNumber,
    expiryDate,
    birthDate,
    nationality,
    rawText
  };
}