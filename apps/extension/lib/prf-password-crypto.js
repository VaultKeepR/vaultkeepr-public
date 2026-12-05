












const PRF_PWD_HKDF_INFO = new TextEncoder().encode("vk-prf-pwd-v1");







async function deriveAesKey(prfKey, salt) {
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(prfKey),
    "HKDF",
    false,
    ["deriveKey"]
  );
  return crypto.subtle.deriveKey(
    { name: "HKDF", hash: "SHA-256", salt, info: PRF_PWD_HKDF_INFO },
    keyMaterial,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

function toBase64(buf) {
  return btoa(String.fromCharCode(...new Uint8Array(buf)));
}

function fromBase64(str) {
  const binary = atob(str);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}











export async function encryptPasswordForPrf(password, prfKey, credentialId) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const nonce = crypto.getRandomValues(new Uint8Array(12));
  const aesKey = await deriveAesKey(prfKey, salt);



  const encryptParams = { name: "AES-GCM", iv: nonce };
  if (credentialId) {
    encryptParams.additionalData = new TextEncoder().encode(credentialId);
  }

  const ciphertext = await crypto.subtle.encrypt(
    encryptParams,
    aesKey,
    new TextEncoder().encode(password)
  );

  return JSON.stringify({
    v: credentialId ? 2 : 1,
    s: toBase64(salt),
    n: toBase64(nonce),
    c: toBase64(ciphertext),
    ...(credentialId ? { kid: credentialId } : {})
  });
}











export async function decryptPasswordFromPrf(
encryptedBlob,
prfKey,
credentialId)
{
  const blob = JSON.parse(encryptedBlob);
  if (blob.v !== 1 && blob.v !== 2)
  throw new Error("Unsupported PRF password blob version");
  const salt = fromBase64(blob.s);
  const nonce = fromBase64(blob.n);
  const ciphertext = fromBase64(blob.c);
  const aesKey = await deriveAesKey(prfKey, salt);



  const decryptParams = { name: "AES-GCM", iv: nonce };
  if (blob.v === 2) {
    const kid = credentialId || blob.kid;
    if (kid) {
      decryptParams.additionalData = new TextEncoder().encode(kid);
    }
  }

  const plaintext = await crypto.subtle.decrypt(
    decryptParams,
    aesKey,
    ciphertext
  );
  return new TextDecoder().decode(plaintext);
}






export function isPrfEncryptedBlob(value) {
  if (!value || typeof value !== "string") return false;
  if (!value.startsWith("{")) return false;
  try {
    const parsed = JSON.parse(value);
    if (parsed.v === 1 && parsed.s && parsed.n && parsed.c) return true;
    if (parsed.v === 2 && parsed.s && parsed.n && parsed.c && parsed.kid)
    return true;
    return false;
  } catch {
    return false;
  }
}