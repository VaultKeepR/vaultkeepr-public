import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";
import {
  checkVaultBreaches,
  getPwnedCountForHash,
  type VaultEntry } from
"@vaultkeepr/core";
import { sha1 } from "@noble/hashes/legacy.js";
import { utf8ToBytes, bytesToHex } from "@noble/hashes/utils.js";

const ENABLED_KEY = "vaultkeeper_breach_alerts_enabled";
const LAST_CHECK_KEY = "vaultkeeper_breach_alert_last_check";
const BASELINE_KEY = "vaultkeeper_breach_alert_baseline";
// préfixe vaultKeeper* → nettoyé par vaultLockCleanup au reset du coffre
const SHA_CACHE_KEY = "vaultKeeperBreachShaCache";
const MESSAGES_KEY = "vaultkeeper_breach_alert_messages";
const CHANNEL_ID = "breach-alerts";
const MIN_INTERVAL_MS = 24 * 60 * 60 * 1000;
const HIBP_DELAY_MS = 1200;

export interface BreachAlertMessages {
  titleOne: string;
  titleMany: string;
  bodyOne: string;
  bodyMany: string;
  channelName: string;
}

const DEFAULT_MESSAGES: BreachAlertMessages = {
  titleOne: "Compromised password detected",
  titleMany: "{n} compromised passwords detected",
  bodyOne: "A password in your vault appeared in a new breach. Open VaultKeepR to change it.",
  bodyMany: "{n} passwords in your vault appeared in new breaches. Open VaultKeepR to change them.",
  channelName: "Breach alerts"
};

export async function areBreachAlertsEnabled(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(ENABLED_KEY)) === "true";
  } catch {
    return false;
  }
}

export async function setBreachAlertsEnabled(enabled: boolean, channelName?: string): Promise<boolean> {
  if (!enabled) {
    await AsyncStorage.setItem(ENABLED_KEY, "false");
    await AsyncStorage.removeItem(SHA_CACHE_KEY);
    await AsyncStorage.removeItem(MESSAGES_KEY);
    try {
      await Notifications.cancelAllScheduledNotificationsAsync();
    } catch {
      // annulation best-effort
    }
    return true;
  }
  try {
    const perm = await Notifications.requestPermissionsAsync();
    if (!perm.granted) return false;
    await AsyncStorage.setItem(ENABLED_KEY, "true");
    await ensureChannel(channelName || "VaultKeepr");
    return true;
  } catch {
    return false;
  }
}

async function ensureChannel(channelName: string): Promise<void> {
  // Android 8+ exige un canal ; no-op sur iOS
  try {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: channelName,
      importance: Notifications.AndroidImportance.HIGH
    });
  } catch {
    // le canal est optionnel sur iOS
  }
}

function sha1HexOf(password: string): string {
  return bytesToHex(sha1(utf8ToBytes(password))).toUpperCase();
}

async function cacheBreachHashes(entries: VaultEntry[]): Promise<void> {
  // le check app fermée ne peut pas déchiffrer le coffre : on stocke les
  // empreintes SHA-1 (modèle k-anonymity HIBP, jamais les mots de passe)
  const loginEntries = entries.filter((e) => {
    return e.url?.trim() && e.password?.trim();
  });
  const cache: Record<string, string> = {};
  for (const entry of loginEntries) {
    cache[entry.id] = sha1HexOf(entry.password);
  }
  await AsyncStorage.setItem(SHA_CACHE_KEY, JSON.stringify(cache));
}

async function persistMessages(messages: BreachAlertMessages): Promise<void> {
  await AsyncStorage.setItem(MESSAGES_KEY, JSON.stringify(messages)).catch(() => {});
}

export async function maybeRunScheduledBreachCheck(
  entries: VaultEntry[],
  messages: BreachAlertMessages
): Promise<void> {
  try {
    if ((await AsyncStorage.getItem(ENABLED_KEY)) !== "true") return;
    await persistMessages(messages);
    const lastStr = await AsyncStorage.getItem(LAST_CHECK_KEY);
    const last = lastStr ? Number(lastStr) : 0;
    if (Date.now() - last < MIN_INTERVAL_MS) return;
    await AsyncStorage.setItem(LAST_CHECK_KEY, String(Date.now()));

    const report = await checkVaultBreaches(entries);
    const count = report.breachedCount;
    const baseStr = await AsyncStorage.getItem(BASELINE_KEY);
    if (baseStr === null) {
      // premier passage : on pose la baseline sans alerter sur l'existant
      await AsyncStorage.setItem(BASELINE_KEY, String(count));
      await cacheBreachHashes(entries);
      return;
    }
    await AsyncStorage.setItem(BASELINE_KEY, String(count));
    if (count > (Number(baseStr) || 0)) {
      await Notifications.setNotificationHandler({
        handleNotification: async () => ({
          shouldShowAlert: true,
          shouldShowBanner: true,
          shouldShowList: true,
          shouldPlaySound: true,
          shouldSetBadge: false
        })
      });
      await ensureChannel(messages.channelName);
      const n = String(count);
      await Notifications.scheduleNotificationAsync({
        content: {
          title: (count === 1 ? messages.titleOne : messages.titleMany).replace("{n}", n),
          body: (count === 1 ? messages.bodyOne : messages.bodyMany).replace("{n}", n)
        },
        trigger: { seconds: 2, channelId: CHANNEL_ID } as any
      });
    }
    await cacheBreachHashes(entries);
  } catch {
    // l'alerte est best-effort, jamais bloquante
  }
}

// Tâche de fond (expo-background-task) : rejoue le scan HIBP sur les
// empreintes en cache — aucun déchiffrement du coffre nécessaire.
export async function maybeRunBackgroundBreachCheck(): Promise<boolean> {
  try {
    if ((await AsyncStorage.getItem(ENABLED_KEY)) !== "true") return false;
    const lastStr = await AsyncStorage.getItem(LAST_CHECK_KEY);
    const last = lastStr ? Number(lastStr) : 0;
    if (Date.now() - last < MIN_INTERVAL_MS) return false;

    const rawCache = await AsyncStorage.getItem(SHA_CACHE_KEY);
    if (!rawCache) return false;
    const cache = JSON.parse(rawCache) as Record<string, string>;
    const ids = Object.keys(cache);
    if (!ids.length) return false;

    await AsyncStorage.setItem(LAST_CHECK_KEY, String(Date.now()));

    let count = 0;
    for (let i = 0; i < ids.length; i++) {
      try {
        const breaches = await getPwnedCountForHash(cache[ids[i]]);
        if (breaches > 0) count++;
      } catch {
        // une entrée en échec ne bloque pas le scan
      }
      if (i < ids.length - 1) await new Promise((resolve) => setTimeout(resolve, HIBP_DELAY_MS));
    }

    const baseStr = await AsyncStorage.getItem(BASELINE_KEY);
    if (baseStr === null) {
      await AsyncStorage.setItem(BASELINE_KEY, String(count));
      return true;
    }
    await AsyncStorage.setItem(BASELINE_KEY, String(count));
    if (count > (Number(baseStr) || 0)) {
      const messages: BreachAlertMessages =
      JSON.parse((await AsyncStorage.getItem(MESSAGES_KEY)) ?? "null") ?? DEFAULT_MESSAGES;
      await ensureChannel(messages.channelName);
      const n = String(count);
      await Notifications.scheduleNotificationAsync({
        content: {
          title: (count === 1 ? messages.titleOne : messages.titleMany).replace("{n}", n),
          body: (count === 1 ? messages.bodyOne : messages.bodyMany).replace("{n}", n)
        },
        trigger: { seconds: 2, channelId: CHANNEL_ID } as any
      });
    }
    return true;
  } catch {
    return false;
  }
}