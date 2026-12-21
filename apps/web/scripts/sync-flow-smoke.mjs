#!/usr/bin/env node















import { readFileSync, existsSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { Wallet } from "ethers";
import {
  addEntry,
  createEmptyVault,
  decryptVault,
  deriveKeyFromPasswordAndSignatureArgon2,
  encryptVault,
  generateSaltArgon2,
  getChecksumAddress,
  parseVault,
  serializeVault } from
"@vaultkeepr/core";
import { fetchFromStorage, setIpfsGateways } from "@vaultkeepr/ipfs";
import { formatAutosaveDelegationMessage } from "./wallet-delegation-message.mjs";

const SIGN_MESSAGE_PREFIX = "Vault Keeper unlock\n";
const CID_SIGN_PREFIX = "VaultKeepR CID Update:";

function fail(msg) {
  console.error("\x1b[31m✗\x1b[0m", msg);
  process.exit(1);
}

function ok(msg) {
  console.log("\x1b[32m✓\x1b[0m", msg);
}

function hexToBytes(hex) {
  const h = hex.replace(/^0x/, "");
  return new Uint8Array(Buffer.from(h, "hex"));
}

async function encryptVaultPayload(vault, password, signature) {
  const salt = generateSaltArgon2();
  const key = await deriveKeyFromPasswordAndSignatureArgon2(password, signature, salt);
  const plaintext = serializeVault(vault);
  const encrypted = encryptVault(plaintext, key);
  return JSON.stringify({
    ciphertext: encrypted.ciphertext,
    nonce: encrypted.nonce,
    salt: Buffer.from(salt).toString("hex"),
    commitment: encrypted.commitment,
    version: 3,
    updatedAt: Date.now()
  });
}

async function decryptPayloadRaw(raw, password, signature) {
  const payload = JSON.parse(raw);
  if (!payload.ciphertext || !payload.nonce || !payload.salt) {
    throw new Error("Payload invalide");
  }
  const salt = hexToBytes(payload.salt);
  const key = await deriveKeyFromPasswordAndSignatureArgon2(password, signature, salt);
  const encrypted = {
    ciphertext: payload.ciphertext,
    nonce: payload.nonce,
    commitment: payload.commitment,
    version: payload.commitment ? 2 : 1
  };
  const plaintext = decryptVault(encrypted, key);
  return parseVault(plaintext);
}

async function postJson(url, body) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  let data = {};
  try {
    data = await res.json();
  } catch {
    data = {};
  }
  return { res, data };
}

function loadEnvLocalIfPresent() {
  try {
    const dir = dirname(fileURLToPath(import.meta.url));
    const p = join(dir, "..", ".env.local");
    if (!existsSync(p)) return;
    const raw = readFileSync(p, "utf8");
    for (const line of raw.split("\n")) {
      const t = line.trim();
      if (!t || t.startsWith("#")) continue;
      const eq = t.indexOf("=");
      if (eq < 1) continue;
      const k = t.slice(0, eq).trim();
      let v = t.slice(eq + 1).trim();
      if (
      v.startsWith('"') && v.endsWith('"') ||
      v.startsWith("'") && v.endsWith("'"))
      {
        v = v.slice(1, -1);
      }
      if (process.env[k] === undefined) process.env[k] = v;
    }
  } catch {

  }
}

async function main() {
  loadEnvLocalIfPresent();
  const base = (process.env.SYNC_FLOW_BASE_URL || "http://127.0.0.1:3000").replace(/\/$/, "");
  const gw =
  process.env.SYNC_FLOW_IPFS_GATEWAY ||
  process.env.NEXT_PUBLIC_IPFS_GATEWAY ||
  "";
  if (gw) {
    setIpfsGateways([gw.replace(/\/$/, "")]);
    ok(`Gateway IPFS : ${gw}`);
  } else {
    console.warn(
      "[sync-flow-smoke] Aucune SYNC_FLOW_IPFS_GATEWAY / NEXT_PUBLIC_IPFS_GATEWAY : fetch public uniquement (peut échouer en local)."
    );
  }

  const pk = process.env.SYNC_FLOW_PRIVATE_KEY?.trim();
  const wallet = pk ? new Wallet(pk) : Wallet.createRandom();
  const address = wallet.address.toLowerCase();
  const checksumAddr = getChecksumAddress(wallet.address);
  console.log("Wallet test :", checksumAddr);

  const password = `smoke-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

  const unlockMsg = `${SIGN_MESSAGE_PREFIX}${checksumAddr}`;
  const unlockSig = await wallet.signMessage(unlockMsg);

  let vault = createEmptyVault();
  vault = addEntry(vault, {
    url: "https://smoke.vaultkeepr.test",
    username: "smoke",
    password: "secret"
  });

  const payload1 = await encryptVaultPayload(vault, password, unlockSig);


  {
    const { res, data } = await postJson(`${base}/api/ipfs/upload`, {
      encryptedPayload: payload1,
      walletAddress: address
    });
    if (!res.ok) fail(`Upload manuel : ${res.status} ${JSON.stringify(data)}`);
    const cid = data.cid;
    if (!cid) fail("Upload manuel : CID manquant");

    const cidSig = await wallet.signMessage(`${CID_SIGN_PREFIX}${cid}`);
    const pub = await postJson(`${base}/api/vault-cid`, {
      walletAddress: address,
      cid,
      signature: cidSig
    });
    if (!pub.res.ok) fail(`Publication CID : ${pub.res.status} ${JSON.stringify(pub.data)}`);

    const getCid = await fetch(`${base}/api/vault-cid?wallet=${encodeURIComponent(address)}`);
    const ptr = await getCid.json();
    if (ptr.cid !== cid) fail(`GET vault-cid incohérent : ${JSON.stringify(ptr)}`);

    const raw = await fetchFromStorage(cid);
    const roundTrip = await decryptPayloadRaw(raw, password, unlockSig);
    if (roundTrip.entries.length !== 1) fail("Round-trip manuel : nombre d'entrées incorrect");
    ok("Sauvegarde manuelle + lecture IPFS + déchiffrement");


    const raw2 = await fetchFromStorage(ptr.cid);
    const v2 = await decryptPayloadRaw(raw2, password, unlockSig);
    if (v2.entries[0].url !== vault.entries[0].url) fail("Lecture cross-device simulée : URL différente");
    ok("Lecture cross-device (GET CID + fetch + decrypt)");
  }


  {
    const sessionId = `smoke-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    const expiryTimestamp = Math.floor(Date.now() / 1000) + 3600;
    const delMsg = formatAutosaveDelegationMessage(sessionId, expiryTimestamp);
    const delSig = await wallet.signMessage(delMsg);

    let vault2 = addEntry(vault, {
      url: "https://smoke-delegation.vaultkeepr.test",
      username: "smoke2",
      password: "secret2"
    });
    const payload2 = await encryptVaultPayload(vault2, password, unlockSig);

    const { res, data } = await postJson(`${base}/api/ipfs/upload`, {
      encryptedPayload: payload2,
      walletAddress: address,
      delegationSignature: delSig,
      sessionId,
      expiryTimestamp
    });
    if (!res.ok) fail(`Upload délégation : ${res.status} ${JSON.stringify(data)}`);
    const cid2 = data.cid;
    if (!cid2) fail("Upload délégation : CID manquant");

    const getCid = await fetch(`${base}/api/vault-cid?wallet=${encodeURIComponent(address)}`);
    const ptr = await getCid.json();
    if (ptr.cid !== cid2) fail(`vault-cid après autosave : attendu ${cid2}, reçu ${ptr.cid}`);

    const raw = await fetchFromStorage(cid2);
    const decrypted = await decryptPayloadRaw(raw, password, unlockSig);
    if (decrypted.entries.length !== 2) fail("Après délégation : 2 entrées attendues");
    ok("Autosave (délégation) + vault-cid + fetch + decrypt");


    const past = Math.floor(Date.now() / 1000) - 60;
    const expiredMsg = formatAutosaveDelegationMessage(`${sessionId}-expired`, past);
    const expiredSig = await wallet.signMessage(expiredMsg);
    const payloadDummy = await encryptVaultPayload(createEmptyVault(), password, unlockSig);
    const expiredTry = await postJson(`${base}/api/ipfs/upload`, {
      encryptedPayload: payloadDummy,
      walletAddress: address,
      delegationSignature: expiredSig,
      sessionId: `${sessionId}-expired`,
      expiryTimestamp: past
    });
    if (expiredTry.res.status !== 403) fail(`Délégation expirée : attendu 403, reçu ${expiredTry.res.status}`);
    ok("Rejet délégation expirée (403)");


    const otherWallet = Wallet.createRandom();
    const wrongDelSig = await otherWallet.signMessage(delMsg);
    const wrongTry = await postJson(`${base}/api/ipfs/upload`, {
      encryptedPayload: payloadDummy,
      walletAddress: address,
      delegationSignature: wrongDelSig,
      sessionId,
      expiryTimestamp
    });
    if (wrongTry.res.status !== 403) fail(`Mauvaise délégation : attendu 403, reçu ${wrongTry.res.status}`);
    ok("Rejet délégation invalide (403)");
  }


  {
    const sessionId = `smoke-pub-${Date.now()}`;
    const expiryTimestamp = Math.floor(Date.now() / 1000) + 1800;
    const delMsg = formatAutosaveDelegationMessage(sessionId, expiryTimestamp);
    const delSig = await wallet.signMessage(delMsg);

    const vault3 = addEntry(createEmptyVault(), {
      url: "https://cid-delegation.vaultkeepr.test",
      username: "u",
      password: "p"
    });
    const payload3 = await encryptVaultPayload(vault3, password, unlockSig);

    const up = await postJson(`${base}/api/ipfs/upload`, {
      encryptedPayload: payload3,
      walletAddress: address
    });
    if (!up.res.ok) fail(`Upload pour test vault-cid délégation : ${up.res.status}`);
    const cidOnly = up.data.cid;

    const pubDel = await postJson(`${base}/api/vault-cid`, {
      walletAddress: address,
      cid: cidOnly,
      delegationSignature: delSig,
      sessionId,
      expiryTimestamp
    });
    if (!pubDel.res.ok) fail(`POST vault-cid (délégation) : ${pubDel.res.status} ${JSON.stringify(pubDel.data)}`);
    const check = await fetch(`${base}/api/vault-cid?wallet=${encodeURIComponent(address)}`);
    const j = await check.json();
    if (j.cid !== cidOnly) fail("vault-cid via délégation : CID incorrect");
    ok("POST /api/vault-cid avec délégation (sans signature CID)");
  }

  console.log("\n\x1b[32mTous les tests smoke sync ont réussi.\x1b[0m");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});