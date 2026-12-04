import * as TaskManager from "expo-task-manager";
import * as BackgroundTask from "expo-background-task";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { maybeRunBackgroundBreachCheck } from "./breachAlerts";

export const BACKGROUND_BREACH_TASK = "background-breach-check";
const REGISTERED_KEY = "vaultkeeper_breach_bg_registered";
const ENABLED_KEY = "vaultkeeper_breach_alerts_enabled";

TaskManager.defineTask(BACKGROUND_BREACH_TASK, async () => {
  try {
    const ran = await maybeRunBackgroundBreachCheck();
    return ran ?
    BackgroundTask.BackgroundTaskResult.Success :
    BackgroundTask.BackgroundTaskResult.Failed;
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});

export async function registerBackgroundBreachTask(): Promise<void> {
  try {
    if ((await AsyncStorage.getItem(ENABLED_KEY)) !== "true") return;
    const already = (await AsyncStorage.getItem(REGISTERED_KEY)) === "true";
    if (already) return;
    await BackgroundTask.registerTaskAsync(BACKGROUND_BREACH_TASK, {
      minimumInterval: 240
    });
    await AsyncStorage.setItem(REGISTERED_KEY, "true");
  } catch {
    // l'enregistrement est best-effort ; retenté à la prochaine ouverture
  }
}

export async function unregisterBackgroundBreachTask(): Promise<void> {
  try {
    await BackgroundTask.unregisterTaskAsync(BACKGROUND_BREACH_TASK);
  } catch {
    // best-effort
  } finally {
    await AsyncStorage.removeItem(REGISTERED_KEY).catch(() => {});
  }
}