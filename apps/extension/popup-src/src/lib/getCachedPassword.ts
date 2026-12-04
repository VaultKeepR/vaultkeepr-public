import { sendMessage } from "./chromeMessaging";












export async function getCachedPassword(): Promise<string | null> {
  try {
    const res = await sendMessage<{ok: boolean;password?: string | null;}>({
      type: "GET_CACHED_PASSWORD"
    });
    if (res?.ok && typeof res.password === "string" && res.password.length > 0) {
      return res.password;
    }
    return null;
  } catch {
    return null;
  }
}