











import pako from "pako";
import { keccak256, encodePacked, stringToHex } from "viem";



export const EAS_SCHEMA_UID = "0x838f189fd26772430406c809f3afdc9aaf684c0f07e193703e841b41a5d8c3ad";

const EAS_CONTRACT_BASE = "0x4200000000000000000000000000000000000021";
const EAS_CHAIN_ID = 8453;
const EAS_DOMAIN_NAME = "EAS Attestation";
const EAS_DOMAIN_VERSION = "0.26";
const ZERO_BYTES32 = "0x0000000000000000000000000000000000000000000000000000000000000000";
const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";

const VK_ATTESTATION_KEY = "vk_security_attestation";



export interface SecurityMetrics {
  securityScore: number;
  totalCredentials: number;
  criticalPasswords: number;
  weakPasswords: number;
  fairPasswords: number;
  strongPasswords: number;
  reusedPasswords: number;
  hasBreaches: boolean;
  unlimitedApprovals: number;
  dappsTracked: number;
}





export interface EASOffchainAttestation {
  domain: {
    name: string;
    version: string;
    chainId: number;
    verifyingContract: string;
  };
  primaryType: "Attest";
  types: {
    Attest: Array<{name: string;type: string;}>;
  };
  message: {
    version: number;
    schema: string;
    recipient: string;
    time: number;
    expirationTime: number;
    revocable: boolean;
    refUID: string;
    data: string;
  };
  signature: {r: string;s: string;v: number;};
  uid: string;
  version: number;
}

export interface SecurityAttestation {

  eas: EASOffchainAttestation;
  easScanUrl: string;


  app: "VaultKeepR";
  version: 1;
  walletAddress: string;
  metrics: SecurityMetrics;
  timestamp: number;
  expiresAt: number;
}

export type BadgeLevel = "platinum" | "gold" | "silver" | "bronze" | "none";



export function getBadgeLevel(metrics: SecurityMetrics): BadgeLevel {
  const { securityScore, criticalPasswords, hasBreaches, unlimitedApprovals } = metrics;

  if (securityScore >= 90 && criticalPasswords === 0 && !hasBreaches && unlimitedApprovals === 0) {
    return "platinum";
  }
  if (securityScore >= 75 && criticalPasswords === 0 && !hasBreaches) {
    return "gold";
  }
  if (securityScore >= 50 && !hasBreaches) {
    return "silver";
  }
  if (securityScore >= 25) {
    return "bronze";
  }
  return "none";
}

export const BADGE_CONFIG: Record<BadgeLevel, {
  color: string;
  colorFrom: string;
  colorTo: string;
  bg: string;
  border: string;
  glow: string;
  label: {en: string;fr: string;};
  desc: {en: string;fr: string;};
}> = {
  platinum: {
    color: "#a78bfa",
    colorFrom: "#c4b5fd",
    colorTo: "#7c3aed",
    bg: "rgba(167,139,250,0.08)",
    border: "rgba(167,139,250,0.25)",
    glow: "rgba(167,139,250,0.35)",
    label: { en: "Platinum Shield", fr: "Bouclier Platine" },
    desc: { en: "Outstanding security posture", fr: "Posture de sécurité exceptionnelle" }
  },
  gold: {
    color: "#fbbf24",
    colorFrom: "#fde68a",
    colorTo: "#d97706",
    bg: "rgba(251,191,36,0.08)",
    border: "rgba(251,191,36,0.25)",
    glow: "rgba(251,191,36,0.35)",
    label: { en: "Gold Shield", fr: "Bouclier Or" },
    desc: { en: "Excellent security practices", fr: "Pratiques de sécurité excellentes" }
  },
  silver: {
    color: "#94a3b8",
    colorFrom: "#cbd5e1",
    colorTo: "#64748b",
    bg: "rgba(148,163,184,0.08)",
    border: "rgba(148,163,184,0.25)",
    glow: "rgba(148,163,184,0.25)",
    label: { en: "Silver Shield", fr: "Bouclier Argent" },
    desc: { en: "Good security with room to improve", fr: "Bonne sécurité, marge d'amélioration" }
  },
  bronze: {
    color: "#f97316",
    colorFrom: "#fdba74",
    colorTo: "#c2410c",
    bg: "rgba(249,115,22,0.08)",
    border: "rgba(249,115,22,0.25)",
    glow: "rgba(249,115,22,0.30)",
    label: { en: "Bronze Shield", fr: "Bouclier Bronze" },
    desc: { en: "Basic security — improvements needed", fr: "Sécurité basique — améliorations nécessaires" }
  },
  none: {
    color: "#ef4444",
    colorFrom: "#fca5a5",
    colorTo: "#b91c1c",
    bg: "rgba(239,68,68,0.08)",
    border: "rgba(239,68,68,0.25)",
    glow: "rgba(239,68,68,0.25)",
    label: { en: "No Badge", fr: "Pas de badge" },
    desc: { en: "Critical issues detected", fr: "Problèmes critiques détectés" }
  }
};






function padHex32(hex: string): string {
  const clean = hex.startsWith("0x") ? hex.slice(2) : hex;
  return clean.padStart(64, "0");
}




function encodeUint(value: number | bigint): string {
  return padHex32(BigInt(value).toString(16));
}




function encodeBool(value: boolean): string {
  return padHex32(value ? "1" : "0");
}





function encodeString(value: string): {headSlot: string;tail: string;} {
  const encoder = new TextEncoder();
  const bytes = encoder.encode(value);
  const lengthHex = padHex32(BigInt(bytes.length).toString(16));
  let dataHex = "";
  for (const b of bytes) {
    dataHex += b.toString(16).padStart(2, "0");
  }

  const padLen = (32 - bytes.length % 32) % 32;
  dataHex += "0".repeat(padLen * 2);
  return {
    headSlot: "",
    tail: lengthHex + dataHex
  };
}







export function abiEncodeSchemaData(metrics: SecurityMetrics): string {



  const staticSlots = [
  padHex32((10 * 32).toString(16)),
  encodeUint(1),
  encodeUint(metrics.securityScore),
  encodeUint(metrics.totalCredentials),
  encodeUint(metrics.criticalPasswords),
  encodeUint(metrics.weakPasswords),
  encodeUint(metrics.strongPasswords),
  encodeUint(metrics.reusedPasswords),
  encodeBool(metrics.hasBreaches),
  encodeUint(metrics.unlimitedApprovals)];


  const appString = encodeString("VaultKeepR");

  return "0x" + staticSlots.join("") + appString.tail;
}




const EAS_ATTEST_TYPE = [
{ name: "version", type: "uint16" },
{ name: "schema", type: "bytes32" },
{ name: "recipient", type: "address" },
{ name: "time", type: "uint64" },
{ name: "expirationTime", type: "uint64" },
{ name: "revocable", type: "bool" },
{ name: "refUID", type: "bytes32" },
{ name: "data", type: "bytes" }];


const EIP712_DOMAIN_TYPE = [
{ name: "name", type: "string" },
{ name: "version", type: "string" },
{ name: "chainId", type: "uint256" },
{ name: "verifyingContract", type: "address" }];






export function buildEASTypedData(
walletAddress: string,
metrics: SecurityMetrics,
timestamp: number,
expirationTime: number,
schemaUID: string = EAS_SCHEMA_UID)
{
  const data = abiEncodeSchemaData(metrics);

  return {
    domain: {
      name: EAS_DOMAIN_NAME,
      version: EAS_DOMAIN_VERSION,
      chainId: EAS_CHAIN_ID,
      verifyingContract: EAS_CONTRACT_BASE
    },
    primaryType: "Attest" as const,
    types: {
      EIP712Domain: EIP712_DOMAIN_TYPE,
      Attest: EAS_ATTEST_TYPE
    },
    message: {
      version: 1,
      schema: schemaUID,
      recipient: walletAddress,
      time: String(timestamp),
      expirationTime: String(expirationTime),
      revocable: true,
      refUID: ZERO_BYTES32,
      data
    }
  };
}






export function parseSignature(sig: string): {r: string;s: string;v: number;} {
  const clean = sig.startsWith("0x") ? sig.slice(2) : sig;
  if (clean.length !== 130) throw new Error("Invalid signature length");
  const r = "0x" + clean.slice(0, 64);
  const s = "0x" + clean.slice(64, 128);
  let v = parseInt(clean.slice(128, 130), 16);

  if (v < 27) v += 27;
  return { r, s, v };
}








export function buildEASScanUrl(sig: EASOffchainAttestation, signer: string): string {

  const compacted = [
  sig.domain.version,
  sig.domain.chainId,
  sig.domain.verifyingContract,
  sig.signature.r,
  sig.signature.s,
  sig.signature.v,
  signer,
  sig.uid,
  sig.message.schema,
  sig.message.recipient === ZERO_ADDRESS ? "0" : sig.message.recipient,
  Number(sig.message.time),
  Number(sig.message.expirationTime),
  sig.message.refUID === ZERO_BYTES32 ? "0" : sig.message.refUID,
  sig.message.revocable,
  sig.message.data,
  0,
  sig.message.version];


  const json = JSON.stringify(compacted);
  const compressed = pako.deflate(json, { level: 9 });


  let binary = "";
  for (let i = 0; i < compressed.length; i++) {
    binary += String.fromCharCode(compressed[i]);
  }
  const base64 = btoa(binary);

  return `https://base.easscan.org/offchain/url/#attestation=${encodeURIComponent(base64)}`;
}






export function buildEASAttestation(
walletAddress: string,
metrics: SecurityMetrics,
signature: string,
timestamp: number,
expirationTime: number,
schemaUID: string = EAS_SCHEMA_UID)
: {attestation: SecurityAttestation;easScanUrl: string;} {
  const { r, s, v } = parseSignature(signature);
  const typedData = buildEASTypedData(walletAddress, metrics, timestamp, expirationTime, schemaUID);

  const schemaBytes = stringToHex(schemaUID);
  const uidHex = keccak256(
    encodePacked(
      ["uint16", "bytes", "address", "address", "uint64", "uint64", "bool", "bytes32", "bytes", "uint32"],
      [
      1,
      schemaBytes,
      walletAddress as `0x${string}`,
      ZERO_ADDRESS as `0x${string}`,
      BigInt(timestamp),
      BigInt(expirationTime),
      true,
      ZERO_BYTES32 as `0x${string}`,
      typedData.message.data as `0x${string}`,
      0]

    )
  );

  const eas: EASOffchainAttestation = {
    domain: typedData.domain,
    primaryType: "Attest",
    types: { Attest: EAS_ATTEST_TYPE },
    signature: { r, s, v },
    uid: uidHex,
    version: 1,

    message: {
      version: 1,
      schema: schemaUID,
      recipient: walletAddress,
      time: timestamp,
      expirationTime,
      revocable: true,
      refUID: ZERO_BYTES32,
      data: typedData.message.data
    }
  };

  const easScanUrl = buildEASScanUrl(eas, walletAddress);

  const attestation: SecurityAttestation = {
    eas,
    easScanUrl,
    app: "VaultKeepR",
    version: 1,
    walletAddress,
    metrics,
    timestamp,
    expiresAt: expirationTime > 0 ? expirationTime * 1000 : timestamp + 30 * 24 * 60 * 60 * 1000
  };

  return { attestation, easScanUrl };
}



export async function saveAttestation(attestation: SecurityAttestation): Promise<void> {
  if (typeof chrome !== "undefined" && chrome.storage?.local) {
    await chrome.storage.local.set({ [VK_ATTESTATION_KEY]: attestation });
  }
}

export async function loadAttestation(): Promise<SecurityAttestation | null> {
  if (typeof chrome === "undefined" || !chrome?.storage?.local) return null;
  return new Promise((resolve) => {
    chrome.storage.local.get(VK_ATTESTATION_KEY, (r: Record<string, any>) => {
      const att = r[VK_ATTESTATION_KEY];
      if (att && att.eas && att.timestamp) {

        if (att.expiresAt && Date.now() > att.expiresAt) {
          resolve(null);
        } else {
          resolve(att as SecurityAttestation);
        }
      } else {
        resolve(null);
      }
    });
  });
}

export async function clearAttestation(): Promise<void> {
  if (typeof chrome !== "undefined" && chrome.storage?.local) {
    await chrome.storage.local.remove(VK_ATTESTATION_KEY);
  }
}



export function getShareableUrl(attestation: SecurityAttestation): string {
  return attestation.easScanUrl;
}