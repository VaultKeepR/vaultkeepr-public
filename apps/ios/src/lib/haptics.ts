
















import * as Haptics from "expo-haptics";
import { Platform } from "react-native";

const IS_IOS = Platform.OS === "ios";





export function hapticLight() {
  if (!IS_IOS) return;
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}





export function hapticMedium() {
  if (!IS_IOS) return;
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
}





export function hapticHeavy() {
  if (!IS_IOS) return;
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
}




export function hapticSuccess() {
  if (!IS_IOS) return;
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
}




export function hapticWarning() {
  if (!IS_IOS) return;
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
}




export function hapticError() {
  if (!IS_IOS) return;
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
}




export function hapticSelection() {
  if (!IS_IOS) return;
  Haptics.selectionAsync().catch(() => {});
}