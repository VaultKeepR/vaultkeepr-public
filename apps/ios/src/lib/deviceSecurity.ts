









import { Platform } from "react-native";





const JAILBREAK_INDICATORS = {
  ios: [
  "/Applications/Cydia.app",
  "/Library/MobileSubstrate/MobileSubstrate.dylib",
  "/bin/bash",
  "/usr/sbin/sshd",
  "/etc/apt",
  "/private/var/lib/apt/",
  "/usr/bin/ssh",
  "/private/var/stash",
  "/private/var/lib/cydia",
  "/private/var/tmp/cydia.log",
  "/Applications/Sileo.app",
  "/Applications/Zeppelin.app",
  "/Applications/blackra1n.app",
  "/Applications/IntelliScreen.app",
  "/Applications/SBSettings.app"],

  android: [
  "/system/app/Superuser.apk",
  "/system/xbin/su",
  "/system/bin/su",
  "/system/app/SuperSU.apk",
  "/data/local/su",
  "/data/local/bin/su",
  "/data/local/xbin/su",
  "/sbin/su",
  "/su/bin/su",
  "/system/app/Superuser.apk",
  "/system/sd/xbin/su",
  "/system/framework/tiramisu-dex.jar"]

};









export async function detectJailbreak(): Promise<boolean> {
  const indicators = Platform.OS === "ios" ?
  JAILBREAK_INDICATORS.ios :
  JAILBREAK_INDICATORS.android;

  try {

    const FileSystem = await import("expo-file-system");
    for (const path of indicators) {
      try {
        const info = await FileSystem.getInfoAsync(path);
        if (info.exists) return true;
      } catch {

      }
    }
  } catch {

  }



  try {
    const FS = await import("expo-file-system");
    const testPath = FS.Paths.document.uri + ".__vk_jailbreak_test_" + Date.now();
    await FS.writeAsStringAsync(testPath, "test");
    await FS.deleteAsync(testPath);


  } catch {

  }

  return false;
}





let _jailbreakCache: boolean | null = null;

export function getCachedJailbreakStatus(): boolean | null {
  return _jailbreakCache;
}

export async function refreshJailbreakStatus(): Promise<boolean> {
  _jailbreakCache = await detectJailbreak();
  return _jailbreakCache;
}