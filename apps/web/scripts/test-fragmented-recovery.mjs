#!/usr/bin/env node
















import { computeLookupIdHash, getFragmentFromChain, isContractConfigured } from "@vaultkeepr/recovery";

const recoveryId = (process.argv[2] || process.env.RECOVERY_ID || "").trim();

if (!recoveryId) {
  console.error(
    "Usage: npm run test:fragmented-recovery -- <recoveryId32hex>\n" +
    "   ou: RECOVERY_ID=... node scripts/test-fragmented-recovery.mjs"
  );
  process.exit(1);
}

if (recoveryId.length !== 32 || !/^[a-fA-F0-9]+$/.test(recoveryId)) {
  console.error("Erreur: la Recovery ID doit être 32 caractères hexadécimaux (identique à celle du setup).");
  process.exit(1);
}

const API_BASE = (process.env.API_BASE || "https://app.vaultkeepr.xyz").replace(/\/$/, "");
const IPFS_GATEWAY = (process.env.IPFS_GATEWAY || "https://ipfs.io/ipfs").replace(/\/$/, "");
const contractAddr = (process.env.FRAGMENT_CONTRACT_ADDRESS || "").trim();

function logOk(msg) {
  console.log(`[OK]   ${msg}`);
}

function logFail(msg) {
  console.log(`[FAIL] ${msg}`);
}

function logInfo(msg) {
  console.log(`[--]   ${msg}`);
}

async function fetchIpfsPreview(cid, label) {
  const url = `${IPFS_GATEWAY}/${cid}`;
  try {
    const res = await fetch(url, {
      method: "GET",
      redirect: "follow",
      signal: AbortSignal.timeout(25_000)
    });
    if (!res.ok) {
      logFail(`${label} (CID ${cid.slice(0, 12)}…): HTTP ${res.status} — ${url}`);
      return false;
    }
    const buf = await res.arrayBuffer();
    if (buf.byteLength === 0) {
      logFail(`${label}: réponse vide`);
      return false;
    }
    logOk(`${label}: ${buf.byteLength} octets — ${url}`);
    return true;
  } catch (e) {
    logFail(`${label}: ${e instanceof Error ? e.message : String(e)}`);
    return false;
  }
}

async function main() {
  const lookupIdHash = computeLookupIdHash(recoveryId);
  logInfo(`Recovery ID (32 hex): ${recoveryId}`);
  logInfo(`lookupIdHash (64 hex):  ${lookupIdHash}`);
  logInfo(`API_BASE: ${API_BASE}`);
  logInfo(`IPFS_GATEWAY: ${IPFS_GATEWAY}`);

  const manifestUrl = `${API_BASE}/api/fragmented/${lookupIdHash}`;
  let manifest;
  try {
    const res = await fetch(manifestUrl, { signal: AbortSignal.timeout(20_000) });
    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      logFail(`Manifeste: HTTP ${res.status} — ${manifestUrl}`);
      if (errBody) logInfo(errBody.slice(0, 200));
      process.exitCode = 2;
      return;
    }
    manifest = await res.json();
    logOk(`Manifeste trouvé — ${manifestUrl}`);
  } catch (e) {
    logFail(`Manifeste: ${e instanceof Error ? e.message : String(e)}`);
    process.exitCode = 2;
    return;
  }

  logInfo(`threshold=${manifest.threshold} total=${manifest.total} vaultCid=${manifest.vaultCid || "?"}`);
  const partCids = manifest.partCids && typeof manifest.partCids === "object" ? manifest.partCids : {};
  logInfo(`partCids: ${Object.keys(partCids).length} entrée(s) — indices: ${Object.keys(partCids).sort((a, b) => Number(a) - Number(b)).join(", ") || "—"}`);

  let ipfsOk = 0;
  let ipfsTotal = 0;
  if (manifest.vaultCid) {
    ipfsTotal++;
    if (await fetchIpfsPreview(manifest.vaultCid, "Vault chiffré")) ipfsOk++;
  }
  for (const [idx, cid] of Object.entries(partCids)) {
    if (!cid || typeof cid !== "string") continue;
    ipfsTotal++;
    if (await fetchIpfsPreview(cid, `Part index ${idx}`)) ipfsOk++;
  }

  if (ipfsTotal === 0) {
    logFail("Aucun CID à tester (vaultCid / partCids manquants).");
    process.exitCode = 3;
  } else if (ipfsOk < ipfsTotal) {
    logFail(`IPFS: ${ipfsOk}/${ipfsTotal} réussites — essayez un autre IPFS_GATEWAY si tout échoue.`);
    process.exitCode = 3;
  }

  if (contractAddr) {
    const config = { contractAddress: contractAddr };
    if (!isContractConfigured(config)) {
      logFail("FRAGMENT_CONTRACT_ADDRESS invalide (attendu: 0x + 40 hex).");
      process.exitCode = 4;
    } else {
      try {
        const payload = await getFragmentFromChain(lookupIdHash, config);
        if (payload && payload.length > 0) {
          logOk(`Contrat Base: données présentes (${payload.length} caractères UTF-8 après décodage).`);
        } else {
          logFail("Contrat Base: getFragment renvoie vide (pas de storeFragment pour ce lookupIdHash ?).");
          process.exitCode = 4;
        }
      } catch (e) {
        logFail(`Contrat Base: ${e instanceof Error ? e.message : String(e)}`);
        process.exitCode = 4;
      }
    }
  } else {
    logInfo("Contrat: ignoré (définir FRAGMENT_CONTRACT_ADDRESS pour tester la lecture on-chain).");
  }

  if (process.exitCode && process.exitCode !== 0) return;
  console.log("\nRésumé: manifeste + IPFS accessibles pour ce lookupIdHash. Vérifiez encore le déchiffrement (Recovery ID + 3 parts) dans l’app.");
}

main();