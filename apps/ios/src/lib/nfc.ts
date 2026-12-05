




import { logger } from "@vaultkeepr/logger";
import NfcManager, { Ndef, NfcTech, NfcEvents } from 'react-native-nfc-manager';
import { Platform } from 'react-native';

import { deriveMrzKseed, deriveNfcKey } from "@vaultkeepr/core";
import { Buffer } from "buffer";

let isInitialized = false;

export async function initNfc(): Promise<boolean> {
  if (!NfcManager) return false;
  if (isInitialized) return true;
  try {
    await NfcManager.start();
    const isSupported = await NfcManager.isSupported();
    if (isSupported) {
      isInitialized = true;
    }
    return isSupported;
  } catch (error) {
    logger.error('NFC Initialization error:', error);
    return false;
  }
}

export async function checkNfcSupport(): Promise<boolean> {
  if (!NfcManager) return false;
  try {
    return await NfcManager.isSupported();
  } catch {
    return false;
  }
}




export async function diagnosticNfc(): Promise<string> {
  if (!NfcManager || !NfcTech) return "NFC non supporté";

  const results: string[] = [];


  try {await NfcManager.cancelTechnologyRequest();} catch {}
  try {await NfcManager.invalidateSessionIOS();} catch {}
  try {await NfcManager.start();} catch {}
  await new Promise((r) => setTimeout(r, 500));

  logger.debug("[NFC-Diag] Mode TEST MIFARE PUR...");
  try {

    await NfcManager.requestTechnology([NfcTech.MifareIOS], {
      alertMessage: "Test MIFARE : Approchez votre petit TAG..."
    });

    const tag = await NfcManager.getTag();

    if (typeof __DEV__ !== "undefined" && __DEV__) {
      logger.debug("[NFC-Diag] MIFARE SUCCESS (id only):", tag?.id);
    }

    const msg = `SUCCÈS MIFARE !\nID: ${tag?.id || "Aucun"}\nC'est donc bien une puce Mifare/NTAG.`;
    return msg;
  } catch (e: any) {
    logger.error("[NFC-Diag] Mifare Error:", e);
    return `Échec Mifare: ${e?.message || "Non détecté"}\n\nEssayez de bien coller le tag au sommet de l'iPhone.`;
  } finally {
    try {await NfcManager.cancelTechnologyRequest();} catch {}
  }
}




export async function writeSeedToNdef(encryptedSeed: string, iosMessage = "Hold NTAG213 chip near to register"): Promise<boolean> {
  if (!NfcManager || !Ndef || !NfcTech) return false;

  try {

    logger.debug("[NFC-Write] 1. Cleanup...");
    try {await NfcManager.unregisterTagEvent();} catch {}
    try {await NfcManager.cancelTechnologyRequest();} catch {}
    if (Platform.OS === 'ios') {
      try {await NfcManager.invalidateSessionIOS();} catch {}
    }
    await new Promise((r) => setTimeout(r, 600));


    const tech = Platform.OS === 'ios' ? NfcTech.MifareIOS : NfcTech.Ndef;
    logger.debug(`[NFC-Write] 2. requestTechnology(${tech})...`);

    await NfcManager.requestTechnology(tech, {
      alertMessage: iosMessage
    });

    logger.debug("[NFC-Write] 3. TAG CONNECTED!");



    if (typeof __DEV__ !== "undefined" && __DEV__) {
      logger.debug(`[NFC-Write] Payload string length: <redacted>`);
    }
    const bytes = Ndef.encodeMessage([
    Ndef.textRecord(encryptedSeed)]
    );

    if (!bytes) {
      logger.error("[NFC-Write] Ndef.encodeMessage returned null!");
      return false;
    }


    const ndefStatus = await NfcManager.ndefHandler.getNdefStatus();
    logger.debug(`[NFC-Write] 4. NDEF status=${ndefStatus.status} capacity=${ndefStatus.capacity} msgSize=${bytes.length}`);

    if (ndefStatus.status !== 2) {
      logger.error("[NFC-Write] Tag is not writable! status:", ndefStatus.status);
      throw new Error("Tag non inscriptible (read-only ou non formaté).");
    }


    if (ndefStatus.capacity > 0 && bytes.length > ndefStatus.capacity) {
      logger.error(`[NFC-Write] NDEF message (${bytes.length} bytes) exceeds tag capacity (${ndefStatus.capacity} bytes)`);
      try {await NfcManager.invalidateSessionWithErrorIOS(
          `Capacité insuffisante : ${bytes.length}/${ndefStatus.capacity} octets`
        );} catch {}
      throw new Error(
        `Le mot de passe est trop long pour ce tag NFC.\n` +
        `Message : ${bytes.length} octets / Capacité : ${ndefStatus.capacity} octets.\n\n` +
        `Utilisez un tag NTAG215 (504 octets) ou NTAG216 (888 octets), ` +
        `ou réduisez la longueur du mot de passe (max ~${Math.max(1, Math.floor((ndefStatus.capacity - 45) * 3 / 4 - 16))} caractères pour ce tag).`
      );
    }


    const MAX_RETRIES = 3;
    for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
      try {
        logger.debug(`[NFC-Write] 5. Writing ${bytes.length} bytes (attempt ${attempt}/${MAX_RETRIES})...`);
        await NfcManager.ndefHandler.writeNdefMessage(bytes);
        logger.debug("[NFC-Write] 6. WRITE SUCCESS!");
        break;
      } catch (writeErr: any) {
        const name = writeErr?.constructor?.name || 'Unknown';
        logger.warn(`[NFC-Write] Write attempt ${attempt} failed: ${name}`);
        if (name === 'TagSizeTooSmall') {

          try {await NfcManager.invalidateSessionWithErrorIOS(
              `Tag trop petit (${ndefStatus.capacity} octets)`
            );} catch {}
          throw new Error(
            `Ce tag NFC est trop petit pour stocker le payload chiffré.\n` +
            `Capacité : ${ndefStatus.capacity} octets / Requis : ${bytes.length} octets.\n\n` +
            `Utilisez un tag NTAG215 ou NTAG216, ou réduisez la longueur du mot de passe.`
          );
        }
        if (attempt === MAX_RETRIES) throw writeErr;

        await new Promise((r) => setTimeout(r, 300));
        await NfcManager.ndefHandler.getNdefStatus();
      }
    }

    try {await NfcManager.setAlertMessageIOS('Puce NFC configuree.');} catch {}
    return true;
  } catch (ex: any) {

    if (ex?.code === 200 || ex?.code === "200" || ex?.constructor?.name === 'UserCancel') {
      logger.debug("[NFC-Write] User cancelled.");
      return false;
    }

    const errName = ex?.constructor?.name || 'Unknown';
    const errMsg = ex?.message || String(ex);
    logger.error(`[NFC-Write] ERROR: ${errName}: ${errMsg}`);

    if (errMsg.includes('mot de passe') || errMsg.includes('trop petit') || errMsg.includes('non inscriptible')) {
      throw ex;
    }
    try {await NfcManager.invalidateSessionWithErrorIOS(`Echec NFC (${errName})`);} catch {}
    return false;
  } finally {
    try {await NfcManager.cancelTechnologyRequest();} catch {}
  }
}







export async function readSeedFromNdef(iosMessage = "Hold your VaultKeepR NFC chip near"): Promise<string | null> {
  if (!NfcManager || !Ndef || !NfcTech) return null;

  return new Promise(async (resolve) => {
    let resolved = false;

    try {
      await NfcManager.cancelTechnologyRequest();
      await NfcManager.unregisterTagEvent();
      if (Platform.OS === 'ios') {await NfcManager.invalidateSessionIOS();}
    } catch {}

    await new Promise((r) => setTimeout(r, 800));

    NfcManager.setEventListener(NfcEvents.DiscoverTag, (tag: any) => {
      let payload: string | null = null;

      if (tag && tag.ndefMessage && tag.ndefMessage.length > 0) {
        const ndefRecord = tag.ndefMessage[0];
        payload = Ndef.text.decodePayload(new Uint8Array(ndefRecord.payload as any));
      }

      if (payload && !resolved) {
        resolved = true;
        NfcManager.setAlertMessageIOS('Succès');
        NfcManager.setEventListener(NfcEvents.DiscoverTag, null);
        NfcManager.unregisterTagEvent().catch(() => {});
        resolve(payload);
      }
    });

    try {
      await NfcManager.registerTagEvent({
        alertMessage: iosMessage,
        invalidateAfterFirstRead: true
      });
    } catch (ex: any) {
      NfcManager.setEventListener(NfcEvents.DiscoverTag, null);
      resolved = true;
      resolve(null);
    }
  });
}




async function sendAPDU(cmd: number[]): Promise<number[]> {

  if (NfcManager.isoDepHandler) {
    return await NfcManager.isoDepHandler.transceive(cmd);
  }

  if ((NfcManager as any).sendCommandAPDUIOS) {
    return await (NfcManager as any).sendCommandAPDUIOS(cmd);
  }
  return await NfcManager.transceive(cmd);
}

import { calculateMrzChecksum } from "@vaultkeepr/core";
import { readPassportNfc as nativeReadPassportNfc } from "@vaultkeepr/ocr-native";





export async function readPassportNfc(mrzInfo: {documentNumber: string;birthDate: string;expiryDate: string;}): Promise<any> {

  const sanitize = (str: string) => str.padEnd(9, '<').substring(0, 9).toUpperCase().replace(/O/g, '0').replace(/I/g, '1').replace(/Q/g, '0').replace(/[^A-Z0-9<]/g, '<');
  const sanitizeDate = (str: string) => str.replace(/[^0-9<]/g, '<').padEnd(6, '<');

  const docBase = sanitize(mrzInfo.documentNumber);
  const dobBase = sanitizeDate(mrzInfo.birthDate.replace(/-/g, '').substring(2));
  const expBase = sanitizeDate(mrzInfo.expiryDate.replace(/-/g, '').substring(2));

  const mrzKey = `${docBase}${calculateMrzChecksum(docBase)}${dobBase}${calculateMrzChecksum(dobBase)}${expBase}${calculateMrzChecksum(expBase)}`;



  if (typeof __DEV__ !== "undefined" && __DEV__) {
    logger.debug("[NFC] Starting Passport NFC with MRZ Key: <redacted: PII>");
  }


  try {await NfcManager.cancelTechnologyRequest();} catch {}
  try {await NfcManager.invalidateSessionIOS();} catch {}
  await new Promise((r) => setTimeout(r, 500));

  try {
    const res = await nativeReadPassportNfc(mrzKey);
    return res;
  } catch (ex: any) {
    logger.warn('Passport NFC Error:', ex);
    throw ex;
  }
}




export async function cancelNfcSession(): Promise<void> {
  if (!NfcManager) return;
  try {await NfcManager.cancelTechnologyRequest();} catch {}
}