
export const VALID_TAGS = [
  "banking", "social", "email", "shopping", "dev", "gaming",
  "streaming", "cloud", "education", "health", "travel",
  "government", "crypto", "news", "work", "other"
] as const;













import { logger } from "@vaultkeepr/logger";
import {
  emptyTosFlags,
  type TosAnalysisResult,
  type TosCoverage,
  type TosFlags } from
"./tos-types";



export type TosOnnxEngineLike = {
  isReady(): boolean;
  ensureDownloaded(onProgress?: (stage: string, received?: number, total?: number) => void): Promise<boolean>;
  analyzeClauses(candidates: string[], onProgress?: (stage: string) => void): Promise<any>;
  getThresholds(): Promise<any>;
};

export function getOnnxEngine(): TosOnnxEngineLike | null {
  return ((globalThis as any).__VK_TOS_ONNX__ as TosOnnxEngineLike | undefined) ?? null;
}






const NEG_EN = /\b(?:do not|don['’]t|does not|doesn['’]t|did not|didn['’]t|never|will not|won['’]t|shall not)\b/;
// French negation: "ne … pas", elided "n'… pas", "ni … ni", and standalone "aucun"/"sans".
const NEG_FR = /\b(?:ne|n['’])\s*(?:[\w'’-]+\s+){0,3}?(?:pas|jamais|plus|aucun\w*|rien|ni)\b|\b(?:aucun\w*|sans|ni)\b/;

function detectFlags(text: string, isFr: boolean): {flags: TosFlags;matched: string[];} {
  const flags = emptyTosFlags();
  const matched: string[] = [];

  const sellFr = [
  "vend vos données", "vendre vos données", "partage vos données",
  "partage tes données", "transmet vos données", "transmet tes données",
  "données à des tiers", "données à des fins publicitaires",
  "fins commerciales", "publicité ciblée", "annonceurs",
  "partenaires publicitaires", "revend vos données", "monétise"];

  const sellEn = [
  "sell your data", "sell your personal", "share your data",
  "share your personal", "share your data with third parties",
  "share data with third parties", "to advertisers",
  "advertising partners", "commercial purposes",
  "targeted advertising", "targeted ads", "monetize",
  "data sharing", "sell personal information"];

  const sentencesLoose = (text || "").
  replace(/\s+/g, " ").
  split(/(?<=[.!?])\s+/).
  map((s) => s.trim()).
  filter((s) => s.length > 0);
  const negation = isFr ? NEG_FR : NEG_EN;

  flags.dataSelling = (isFr ? sellFr : sellEn).some((k) =>
  sentencesLoose.some((s) => {
    const lower = s.toLowerCase();
    return lower.includes(k) && !negation.test(lower);
  }));

  const hardDelFr = [
  "ne peut pas être supprimé", "ne peut pas être supprimée",
  "impossible de supprimer", "ne supprimons pas", "conservons vos données",
  "gardons vos données", "ne peut pas être effacé", "aucun droit à l'effacement",
  "aucun droit à l'oubli"];

  const hardDelEn = [
  "cannot be deleted", "cannot delete", "unable to delete",
  "we do not delete", "we retain your data", "we keep your data",
  "cannot be removed", "no right to delete", "no right to erasure"];

  if ((isFr ? hardDelFr : hardDelEn).some((k) => text.includes(k))) flags.hardDeletion = true;

  const trackFr = [
  "piste vos", "tracage", "tracking", "cookies de suivi", "traceurs",
  "réseaux sociaux de suivi", "publicité comportementale",
  "profilage", "fingerprinting", "empreinte numérique"];

  const trackEn = [
  "track you", "tracking cookies", "behavioral advertising",
  "behavioural advertising", "profiling", "fingerprinting",
  "cross-site tracking", "third-party trackers", "audience measurement"];

  flags.tracking = (isFr ? trackFr : trackEn).some((k) =>
  sentencesLoose.some((s) => {
    const lower = s.toLowerCase();
    return lower.includes(k) && !negation.test(lower);
  }));

  const arbFr = [
  "arbitrage obligatoire", "arbitrage contraignant",
  "tribunal arbitral", "résolution par arbitrage",
  "renonce à toute action collective"];

  const arbEn = [
  "mandatory arbitration", "binding arbitration", "arbitration",
  "class action waiver", "waive your right to a jury",
  "waive the right to a jury", "arbitrate"];

  flags.bindingArbitration = (isFr ? arbFr : arbEn).some((k) =>
  sentencesLoose.some((s) => {
    const lower = s.toLowerCase();
    return lower.includes(k) && !negation.test(lower);
  }));

  const uniFr = [
  "pouvons modifier ces", "nous pouvons changer",
  "sans préavis", "notre seule discrétion", "à notre discrétion",
  "nous nous réservons le droit de modifier"];

  const uniEn = [
  "may modify", "can change these",
  "without notice", "sole discretion", "reserve the right to modify",
  "subject to change", "we may update"];

  const uniCtx = isFr ?
  ["modif", "chang", "mettons à jour", "mise à jour", "révis"] :
  ["modif", "chang", "updat", "revis", "amend"];
  const anyTime = isFr ? "à tout moment" : "at any time";
  flags.unilateralChanges =
  (isFr ? uniFr : uniEn).some((k) => text.includes(k)) ||
  sentencesLoose.some((s) => {
    const lower = s.toLowerCase();
    return lower.includes(anyTime) && uniCtx.some((m) => lower.includes(m));
  });

  const liabFr = [
  "ne saurait être tenu responsable", "aucune responsabilité",
  "n'assume aucune responsabilité", "responsabilité limitée",
  "dans toute la mesure permise par la loi"];

  const liabEn = [
  "not liable", "no liability", "not be liable", "shall not be liable",
  "to the fullest extent permitted", "as is", "without warranties"];

  // Word-bounded match: "as is" must not fire inside "this is".
  flags.liabilityLimitation = (isFr ? liabFr : liabEn).some((k) =>
  new RegExp(`(^|[^\\p{L}])${k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=[^\\p{L}]|$)`, "u").test(text));


  const sentences = (text || "").
  replace(/\s+/g, " ").
  split(/(?<=[.!?])\s+/).
  map((s) => s.trim()).
  filter((s) => s.length > 20 && s.length < 300);
  const allKws = [
  ...sellFr, ...sellEn, ...hardDelFr, ...hardDelEn,
  ...trackFr, ...trackEn, ...arbFr, ...arbEn,
  ...uniFr, ...uniEn, ...liabFr, ...liabEn];

  for (const s of sentences) {
    const lower = s.toLowerCase();
    if (allKws.some((k) => lower.includes(k))) matched.push(s);
    if (matched.length >= 5) break;
  }
  return { flags, matched };
}


function computeRiskScore(flags: TosFlags): number {
  const weights: Array<[keyof TosFlags, number]> = [
  ["dataSelling", 30],
  ["hardDeletion", 25],
  ["tracking", 15],
  ["bindingArbitration", 12],
  ["unilateralChanges", 10],
  ["liabilityLimitation", 8]];

  const base = weights.reduce((acc, [k, w]) => acc + (flags[k] ? w : 0), 0);


  return Math.min(100, base);
}

export class VaultKeepR_SLM {





  private classifyDomain(url: string, username: string): string[] {
    let domain = "";
    try {
      domain = new URL(url.startsWith("http") ? url : `https://${url}`).hostname.toLowerCase();
    } catch {
      domain = (url || "").toLowerCase();
    }
    const u = `${domain} ${username || ""}`.toLowerCase();
    const rules: Array<[RegExp, string]> = [
      [/bank|paypal|stripe|revolut|n26|bnp|societe|credit|hsbc|amex|visa|mastercard/i, "banking"],
      [/gmail|outlook|yahoo|proton|mail|zoho|icloud/i, "email"],
      [/facebook|twitter|x\.com|instagram|tiktok|linkedin|discord|snapchat|reddit|mastodon/i, "social"],
      [/netflix|spotify|youtube|twitch|disney|hulu|hbo|prime\.video|deezer|applemusic/i, "streaming"],
      [/github|gitlab|bitbucket|stackoverflow|vercel|netlify|cloudflare|docker|npm|dev\.to/i, "dev"],
      [/aws|azure|gcp|google.*cloud|digitalocean|linode|heroku|scaleway|ovh/i, "cloud"],
      [/binance|coinbase|kraken|metamask|ledger|trezor|kucoin|bybit|uniswap|sushi/i, "crypto"],
      [/amazon|ebay|aliexpress|shopify|etsy|zalando|asos|shein/i, "shopping"],
      [/steampowered|epicgames|playstation|xbox|nintendo|riot|blizzard|battlenet/i, "gaming"],
      [/udemy|coursera|khanacademy|edx|duolingo|memrise|school|univ|edu\b/i, "education"],
      [/doctolib|doctors|health|medical|pharma|mayoclinic|webmd|hospital/i, "health"],
      [/booking|airbnb|expedia|skyscanner|tripadvisor|airfrance|ryanair/i, "travel"],
      [/gov\.|gouv\.|service-public|usa\.gov|irs|admin/i, "government"],
      [/nytimes|guardian|lemonde|cnn|bbc|reuters|bloomberg|mediapart|figaro/i, "news"],
      [/notion|slack|trello|asana|jira|confluence|office365|zoom|google.*workspace|teams/i, "work"],
    ];
    const tags: string[] = [];
    for (const [re, tag] of rules) {
      if (re.test(u) && tags.length < 2) tags.push(tag);
    }
    if (tags.length === 0) tags.push("other");
    return tags.slice(0, 2);
  }

  async categorizeEntries(
    entries: { id: string; url: string; username: string }[],
    _lang: string = "en",
    onProgress?: (done: number, total: number) => void,
  ): Promise<{ tags: Record<string, string[]> }> {
    const BATCH_SIZE = 30;
    const allTags: Record<string, string[]> = {};
    const totalBatches = Math.ceil(entries.length / BATCH_SIZE);
    for (let b = 0; b < totalBatches; b++) {
      const batch = entries.slice(b * BATCH_SIZE, (b + 1) * BATCH_SIZE);
      for (const entry of batch) {
        allTags[entry.id] = this.classifyDomain(entry.url, entry.username);
      }
      if (onProgress) {
        onProgress(Math.min((b + 1) * BATCH_SIZE, entries.length), entries.length);
      }
    }
    return { tags: allTags };
  }

  async init(onProgress?: (progress: {progress: number;text: string;timeElapsed: number;}) => void) {
    logger.debug("[SLM] Moteur on-device prêt (aucun appel réseau)");
    if (onProgress) {
      onProgress({ progress: 1, text: "Analyse locale prête", timeElapsed: 0 });
    }
    return Promise.resolve();
  }






  private normalizeTosResult(
  raw: any,
  isFr: boolean)
  : {dataSelling: boolean;easyDeletion: boolean;summary: string;} {
    const src = raw?.analysis && typeof raw.analysis === "object" ? raw.analysis : raw;

    const dataSelling = !!(src?.dataSelling ?? src?.dataSharing ?? src?.privacyConcerns);
    const easyDeletion = src?.easyDeletion ?? src?.accountDeletion;
    let summary: string | undefined;
    if (typeof src?.summary === "string") {
      summary = src.summary;
    } else if (Array.isArray(src?.dataProtectionIssues) && src.dataProtectionIssues.length > 0) {
      summary = src.dataProtectionIssues.slice(0, 2).join(" ");
    } else if (Array.isArray(src?.issues) && src.issues.length > 0) {
      summary = src.issues.slice(0, 2).join(" ");
    }

    return {
      dataSelling,
      easyDeletion: easyDeletion == null ? true : !!easyDeletion,
      summary: (summary || "").substring(0, 200)
    };
  }





  async analyzeTOS(tosText: string, lang: string = "en"): Promise<{dataSelling: boolean;easyDeletion: boolean;summary: string;}> {
    const isFr = lang === "fr";
    const text = (tosText || "").substring(0, 4000).toLowerCase();


    const sellingFr = [
    "vend vos données", "vendre vos données", "partage vos données",
    "partage tes données", "transmet vos données", "transmet tes données",
    "données à des tiers", "données à des fins publicitaires",
    "fins commerciales", "publicité ciblée", "annonceurs",
    "partenaires publicitaires", "revend vos données", "monétise"];

    const sellingEn = [
    "sell your data", "sell your personal", "share your data",
    "share your personal", "third parties", "third-party",
    "advertising", "advertisers", "commercial purposes",
    "targeted advertising", "targeted ads", "monetize",
    "data sharing", "sell personal information"];

    const sellingHits = (isFr ? sellingFr : sellingEn).filter((k) => text.includes(k));


    const deletionFr = [
    "supprimer votre compte", "supprimer ton compte", "supprimer vos données",
    "supprimer tes données", "droit à l'effacement", "droit à l'oubli",
    "demander la suppression", "suppression de votre compte",
    "fermer votre compte", "supprimer définitivement"];

    const deletionEn = [
    "delete your account", "delete your data", "delete your personal",
    "right to erasure", "right to be forgotten", "request deletion",
    "request to delete", "close your account", "delete account",
    "remove your data", "permanently delete"];

    const deletionHits = (isFr ? deletionFr : deletionEn).filter((k) => text.includes(k));


    const blockedFr = [
    "ne peut pas être supprimé", "ne peut pas être supprimée",
    "impossible de supprimer", "ne supprimons pas", "conservons vos données",
    "gardons vos données", "ne peut pas être effacé"];

    const blockedEn = [
    "cannot be deleted", "cannot delete", "unable to delete",
    "we do not delete", "we retain your data", "we keep your data",
    "cannot be removed", "no right to delete"];

    const blockedHits = (isFr ? blockedFr : blockedEn).filter((k) => text.includes(k));

    const dataSelling = sellingHits.length > 0;


    const easyDeletion = deletionHits.length > 0 && blockedHits.length === 0;


    const sentences = (tosText || "").
    replace(/\s+/g, " ").
    split(/(?<=[.!?])\s+/).
    map((s) => s.trim()).
    filter((s) => s.length > 20 && s.length < 300);
    const allKeywords = [...sellingHits, ...deletionHits, ...blockedHits];
    let bestSentence = "";
    let bestScore = 0;
    for (const s of sentences) {
      const lower = s.toLowerCase();
      const score = allKeywords.reduce((acc, k) => lower.includes(k) ? acc + 1 : acc, 0);
      if (score > bestScore) {
        bestScore = score;
        bestSentence = s;
      }
    }
    const summary = bestSentence ?
    bestSentence.substring(0, 200) :
    isFr ?
    "Aucune clause sensible détectée dans le texte analysé." :
    "No sensitive clause detected in the analyzed text.";

    const result = { dataSelling, easyDeletion, summary };
    logger.debug("[SLM] Analyse locale terminée", {
      dataSelling,
      easyDeletion,
      sellingHits: sellingHits.length,
      deletionHits: deletionHits.length,
      blockedHits: blockedHits.length
    });
    return this.normalizeTosResult(result, isFr);
  }














  async analyzeTOSPipeline(
  text: string,
  lang: string = "en",
  onProgress?: (stage: string) => void)
  : Promise<TosAnalysisResult> {
    const isFr = lang === "fr";
    const full = text || "";

    const clauses = splitClauses(full);
    const candidatesAll = clauses.filter((c) => {
      const lower = c.toLowerCase();
      return askedCandidates().some((k) => lower.includes(k));
    });
    const candidates = candidatesAll.slice(0, MAX_CLAUSES_SCORED);

    const { flags: preFlags, matched } = detectFlags(full.toLowerCase(), isFr);

    let mode: TosAnalysisResult["mode"] = "basic";
    let flags = preFlags;
    let matchedClauses = matched;
    const onnx = getOnnxEngine();
    logger.info(`[SLM] analyze: ready=${!!onnx && onnx.isReady()} candidates=${candidatesAll.length} scored=${candidates.length} chars=${full.length}`);
    onProgress?.(`diag:ready=${!!onnx && onnx.isReady()} candidates=${candidatesAll.length}`);
    if (onnx && onnx.isReady() && candidates.length > 0) {
      try {
        const perClause: Array<Record<string, number>> = [];
        for (let i = 0; i < candidates.length; i += INFERENCE_BATCH) {
          const batch = candidates.slice(i, i + INFERENCE_BATCH);
          perClause.push(...(await onnx.analyzeClauses(batch, onProgress)));
        }
        const thresholds = await onnx.getThresholds();
        logger.info(`[SLM] inference ok: ${perClause.length} clauses, thresholds=${thresholds ? Object.keys(thresholds).length : "none"}`);
        onProgress?.(`diag:inference-ok clauses=${perClause.length}`);
        const fused = fuseClauseScores(perClause, candidates, thresholds, isFr);
        // Union, not replacement: the neural pass can only add flags to the
        // keyword pass, never erase a keyword hit found on the full text.
        flags = unionFlags(preFlags, fused.flags);
        matchedClauses = uniqueLimit([...fused.matched, ...matched], MAX_MATCHED);
        mode = "neural";
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        logger.warn("[SLM] ONNX inference failed — falling back to keyword:", e);
        onProgress?.(`diag:inference-failed: ${msg.substring(0, 300)}`);
      }
    } else if (candidates.length === 0) {
      logger.info("[SLM] no candidate sentences — keyword-only mode");
      onProgress?.("diag:no-candidates");
    }

    const coverage: TosCoverage = {
      totalChars: full.length,
      candidateClauses: candidatesAll.length,
      scoredClauses: mode === "neural" ? candidates.length : 0,
      complete: mode === "neural" && candidatesAll.length <= MAX_CLAUSES_SCORED
    };
    if (!coverage.complete && mode === "neural") {
      logger.info(`[SLM] partial scoring: ${coverage.scoredClauses}/${coverage.candidateClauses} candidate clauses`);
    }

    const riskScore = computeRiskScore(flags);
    const summary = matchedClauses[0] ?? defaultSummary(isFr);
    return {
      riskScore,
      flags,
      summary: summary.substring(0, 200),
      matchedClauses,
      mode,
      coverage
    };
  }
}


// Scoring limits. The whole text is split into clauses (no character cap);
// MAX_CLAUSES_SCORED bounds WASM inference time on very long documents, and
// the result reports coverage when that bound is hit.
const MIN_CLAUSE_CHARS = 20;
const MAX_CLAUSE_CHARS = 400;
const MAX_CLAUSES_SCORED = 200;
const INFERENCE_BATCH = 16;
const MAX_MATCHED = 5;

/**
 * Split a full document into clauses for scoring. Sentences longer than
 * MAX_CLAUSE_CHARS are cut at word boundaries instead of being dropped, so long
 * legal sentences (where most risk wording lives) are still scored.
 */
export function splitClauses(text: string): string[] {
  const sentences = (text || "").
  replace(/\s+/g, " ").
  split(/(?<=[.!?])\s+/).
  map((s) => s.trim()).
  filter((s) => s.length > MIN_CLAUSE_CHARS);

  const out: string[] = [];
  for (const s of sentences) {
    let rest = s;
    while (rest.length > MAX_CLAUSE_CHARS) {
      let cut = rest.lastIndexOf(" ", MAX_CLAUSE_CHARS);
      if (cut <= MIN_CLAUSE_CHARS) cut = MAX_CLAUSE_CHARS;
      out.push(rest.slice(0, cut).trim());
      rest = rest.slice(cut).trim();
    }
    if (rest.length > MIN_CLAUSE_CHARS) out.push(rest);
  }
  return out;
}

function unionFlags(a: TosFlags, b: TosFlags): TosFlags {
  const out = emptyTosFlags();
  for (const k of Object.keys(out) as Array<keyof TosFlags>) {
    out[k] = a[k] || b[k];
  }
  return out;
}

function uniqueLimit(items: string[], limit: number): string[] {
  return Array.from(new Set(items)).slice(0, limit);
}





function askedCandidates(): string[] {
  return [
  "data", "donnée", "information", "advertis", "publicit", "account",
  "compte", "delete", "supprim", "track", "piste", "cookie", "arbitr",
  "modify", "modif", "change", "chang", "notice", "préavis", "liab",
  "responsab", "warrant", "garant", "term", "condition", "consent",
  "consentement", "opt-out", "share", "partage", "sell", "vendre",
  "third", "tiers", "waiver", "renonce", "retain", "conserv"];

}

function defaultSummary(isFr: boolean): string {
  return isFr ?
  "Aucune clause sensible détectée dans le texte analysé." :
  "No sensitive clause detected in the analyzed text.";
}

const LABEL_MAP: Record<string, keyof TosFlags> = {
  data_selling: "dataSelling",
  sale_of_data: "dataSelling",
  data_sharing: "dataSelling",
  third_party_sharing: "dataSelling",
  hard_deletion: "hardDeletion",
  deletion_difficulty: "hardDeletion",
  no_right_to_deletion: "hardDeletion",
  tracking: "tracking",
  cross_site_tracking: "tracking",
  binding_arbitration: "bindingArbitration",
  arbitration: "bindingArbitration",
  class_action_waiver: "bindingArbitration",
  unilateral_changes: "unilateralChanges",
  unilateral_modification: "unilateralChanges",
  liability_limitation: "liabilityLimitation",
  no_warranties: "liabilityLimitation"
};





// Lexical corroboration for the neural pass. The model over-fires on
// dependency wording ("third parties"), on positive deletion statements and
// on "the extension runs on sites you visit". A neural dataSelling,
// hardDeletion or tracking flag only counts when the same clause also carries
// a cue of that category; a negated sale does not count.
const SALE_CUE_EN = /\b(sells?|sold|shares?|sharing|monetiz\w*|advertis\w*|commercial purposes?)\b/;
const SALE_CUE_FR = /\b(vend\w*|partag\w*|transmet\w*|monétis\w*|publicit\w*|fins? commerciales?)\b/;
const DELETION_CUE_EN = /\b(retain\w*|retention|keep|kept|cannot|can not|unable|no right|not be (?:deleted|removed|erased))\b/;
const DELETION_CUE_FR = /\b(conserv\w*|gard\w*|ne peut pas|impossible|aucun droit|ne (?:pouvons|pourrons) pas)\b/;
const TRACKING_CUE_EN = /\b(tracks?|tracking|trackers?|cookies?|fingerprint\w*|profil\w*|behavio\w*|advertis\w*|audience measurement)\b/;
const TRACKING_CUE_FR = /\b(pist\w*|trac[eé]\w*|traceurs?|cookies?|suivi|profil\w*|empreinte|publicit\w*|mesure d'audience)\b/;

function clauseCorroborates(flagKey: keyof TosFlags, clause: string, isFr: boolean): boolean {
  const lower = clause.toLowerCase();
  if (flagKey === "dataSelling") {
    const cue = isFr ? SALE_CUE_FR : SALE_CUE_EN;
    const negation = isFr ? NEG_FR : NEG_EN;
    return cue.test(lower) && !negation.test(lower);
  }
  if (flagKey === "hardDeletion") {
    return (isFr ? DELETION_CUE_FR : DELETION_CUE_EN).test(lower);
  }
  if (flagKey === "tracking") {
    return (isFr ? TRACKING_CUE_FR : TRACKING_CUE_EN).test(lower);
  }
  return true;
}

function fuseClauseScores(
perClause: Array<Record<string, number>>,
clauses: string[],
thresholds?: Record<string, number> | null,
isFr = false)
: {flags: TosFlags;matched: string[];summary: string;} {
  const flags = emptyTosFlags();
  const matched: string[] = [];
  const DEFAULT_THRESHOLD = 0.5;
  perClause.forEach((scores, i) => {
    const clause = clauses[i] || "";
    let flagged = false;
    for (const [label, score] of Object.entries(scores)) {
      const flagKey = LABEL_MAP[label] || label;
      const thr = thresholds?.[label] ?? DEFAULT_THRESHOLD;
      if (typeof flags[flagKey as keyof TosFlags] === "boolean" && score >= thr &&
      clauseCorroborates(flagKey as keyof TosFlags, clause, isFr)) {
        flags[flagKey as keyof TosFlags] = true;
        flagged = true;
      }
    }
    if (flagged && matched.length < 5) matched.push(clause);
  });
  const summary = matched.length > 0 ? matched[0] : "";
  return { flags, matched, summary };
}


export const slmEngine = new VaultKeepR_SLM();