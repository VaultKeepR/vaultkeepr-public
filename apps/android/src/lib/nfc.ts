




let NfcManager: any = null;
let Ndef: any = null;
let NfcTech: any = null;
let NfcEvents: any = null;

try {
  const mod = require('react-native-nfc-manager');
  NfcManager = mod.default;
  Ndef = mod.Ndef;
  NfcTech = mod.NfcTech;
  NfcEvents = mod.NfcEvents;
} catch (e) {
  logger.warn('[VK-NFC] react-native-nfc-manager not available:', e);
}

import { logger } from "@vaultkeepr/logger";
import { deriveMrzKseed, deriveNfcKey, calculateMrzChecksum } from "@vaultkeepr/core";
import { Buffer } from "buffer";
import { Platform } from 'react-native';
import { readPassportNfc as nativeReadPassportNfc } from "@vaultkeepr/ocr-native";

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
    return !!isSupported;
  } catch (error) {

    logger.warn('[VK-NFC] NFC init skipped (no hardware):', error);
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

  try {
    const ndefSupported = await new Promise<boolean>((resolve) => {
      NfcManager.isSupported('Ndef').then((r: boolean) => resolve(r)).catch(() => resolve(false));
    });
    const isoDepSupported = await new Promise<boolean>((resolve) => {
      NfcManager.isSupported('IsoDep').then((r: boolean) => resolve(r)).catch(() => resolve(false));
    });
    results.push(`NDEF: ${ndefSupported}, IsoDep: ${isoDepSupported}`);

    if (!isoDepSupported) {
      return "ERREUR: IsoDep NON supporté sur ce téléphone.";
    }
  } catch (e) {
    logger.debug("[NFC-Diag] isSupported error:", e);
  }

  try {await NfcManager.cancelTechnologyRequest();} catch {}
  await new Promise((r) => setTimeout(r, 1000));

  logger.debug("[NFC-Diag] Attempting IsoDep session...");
  try {
    await NfcManager.requestTechnology(NfcTech.IsoDep, {
      alertMessage: "Approchez votre carte d'identité de l'appareil..."
    });

    const tag = await NfcManager.getTag();
    if (Platform.OS === 'ios') {
      try {await NfcManager.setAlertMessageIOS("Carte détectée");} catch {}
    }
    await new Promise((r) => setTimeout(r, 2000));
    try {await NfcManager.cancelTechnologyRequest();} catch {}

    return "SUCCÈS - Carte détectée via IsoDep !";
  } catch (e: any) {
    const errMsg = e?.message || String(e);
    try {await NfcManager.cancelTechnologyRequest();} catch {}
    return `IsoDep échoué: ${errMsg}`;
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


    const bytes = Ndef.encodeMessage([
    Ndef.textRecord(encryptedSeed)]
    );

    if (!bytes) {
      logger.error("[NFC-Write] Ndef.encodeMessage returned null!");
      return false;
    }



    let ndefStatus: any = null;
    try {
      ndefStatus = await NfcManager.ndefHandler.getNdefStatus();
      logger.debug(`[NFC-Write] 4. NDEF status=${ndefStatus.status} capacity=${ndefStatus.capacity} msgSize=${bytes.length}`);
    } catch (e) {
      logger.warn("[NFC-Write] getNdefStatus not supported on Android, continuing...");
      ndefStatus = { status: 2 };
    }

    if (ndefStatus && ndefStatus.status !== 2) {
      logger.error("[NFC-Write] Tag is not writable! status:", ndefStatus.status);
      return false;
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
        if (attempt === MAX_RETRIES) throw writeErr;

        await new Promise((r) => setTimeout(r, 300));
        try {await NfcManager.ndefHandler.getNdefStatus();} catch {}
      }
    }

    if (Platform.OS === 'ios') {
      try {await NfcManager.setAlertMessageIOS('Puce NFC configuree.');} catch {}
    }
    return true;
  } catch (ex: any) {

    if (ex?.code === 200 || ex?.code === "200" || ex?.constructor?.name === 'UserCancel') {
      logger.debug("[NFC-Write] User cancelled.");
      return false;
    }

    const errName = ex?.constructor?.name || 'Unknown';
    const errMsg = ex?.message || String(ex);
    logger.error(`[NFC-Write] ERROR: ${errName}: ${errMsg}`);
    if (Platform.OS === 'ios') {
      try {await NfcManager.invalidateSessionWithErrorIOS(`Echec NFC (${errName})`);} catch {}
    }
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
        if (Platform.OS === 'ios') {
          try {NfcManager.setAlertMessageIOS('Succès');} catch {}
        }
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

export async function readPassportNfc(mrzInfo: {documentNumber: string;birthDate: string;expiryDate: string;}): Promise<any> {
  const sanitize = (str: string) => str.padEnd(9, '<').substring(0, 9).toUpperCase().replace(/O/g, '0').replace(/I/g, '1').replace(/Q/g, '0').replace(/[^A-Z0-9<]/g, '<');
  const sanitizeDate = (str: string) => str.replace(/[^0-9<]/g, '<').padEnd(6, '<');

  const docBase = sanitize(mrzInfo.documentNumber);
  const dobBase = sanitizeDate(mrzInfo.birthDate.replace(/-/g, '').substring(2));
  const expBase = sanitizeDate(mrzInfo.expiryDate.replace(/-/g, '').substring(2));

  const mrzKey = `${docBase}${calculateMrzChecksum(docBase)}${dobBase}${calculateMrzChecksum(dobBase)}${expBase}${calculateMrzChecksum(expBase)}`;

  logger.debug("[NFC] Starting Passport NFC with MRZ Key:", mrzKey);

  try {await NfcManager.cancelTechnologyRequest();} catch {}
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