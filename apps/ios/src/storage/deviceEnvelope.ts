import * as Keychain from "react-native-keychain";
import { xchacha20poly1305 } from "@noble/ciphers/chacha.js";
import { bytesToHex, hexToBytes, utf8ToBytes, bytesToUtf8 } from "@noble/ciphers/utils.js";






const SERVICE = "com.vaultkeeper.devicekey";
const NONCE_LENGTH = 24;

function textEncode(s: string): Uint8Array {
  return utf8ToBytes(s);
}

function textDecode(b: Uint8Array): string {
  return bytesToUtf8(b);
}

function randomBytes(len: number): Uint8Array {
  const b = new Uint8Array(len);
  if (typeof globalThis.crypto?.getRandomValues !== "function") {
    throw new Error("CSPRNG unavailable: crypto.getRandomValues required for device key");
  }
  globalThis.crypto.getRandomValues(b);
  return b;
}

async function getOrCreateDeviceKey(): Promise<Uint8Array | null> {
  try {
    const existing = await Keychain.getGenericPassword({ service: SERVICE });
    if (existing && existing.password) {
      return hexToBytes(existing.password);
    }
  } catch {

  }


  const key = new Uint8Array(32);
  try {
    if (typeof globalThis.crypto?.getRandomValues === "function") {
      globalThis.crypto.getRandomValues(key);
    } else {
      return null;
    }
    await Keychain.setGenericPassword("vk-device-key", bytesToHex(key), {
      service: SERVICE,
      accessible: Keychain.ACCESSIBLE.WHEN_UNLOCKED_THIS_DEVICE_ONLY
    });
    return key;
  } catch {
    return null;
  }
}

export async function encryptDeviceValue(plaintext: string): Promise<string | null> {
  const key = await getOrCreateDeviceKey();
  if (!key) return null;
  const nonce = randomBytes(NONCE_LENGTH);
  const chacha = xchacha20poly1305(key, nonce);
  const ciphertext = chacha.encrypt(textEncode(plaintext));
  return `${bytesToHex(nonce)}:${bytesToHex(ciphertext)}`;
}

export async function decryptDeviceValue(blob: string): Promise<string | null> {
  const key = await getOrCreateDeviceKey();
  if (!key) return null;
  const idx = blob.indexOf(":");
  if (idx <= 0) return null;
  const nonce = hexToBytes(blob.slice(0, idx));
  const ciphertext = hexToBytes(blob.slice(idx + 1));
  const chacha = xchacha20poly1305(key, nonce);
  try {
    return textDecode(chacha.decrypt(ciphertext));
  } catch {
    return null;
  }
}

export async function clearDeviceKey(): Promise<void> {
  try {
    await Keychain.resetGenericPassword({ service: SERVICE });
  } catch {

  }
}