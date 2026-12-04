import { sanitizeForChromeMessage } from "./serialize";
import type { MessageType, MessageRequest, MessageResponse } from "../types/messages";

const IS_DEV = typeof chrome === "undefined" || !chrome?.runtime?.sendMessage;











export function sendMessage<K extends MessageType>(
message: {type: K;} & MessageRequest<K>)
: Promise<MessageResponse<K>>;
export function sendMessage<T = unknown>(message: unknown): Promise<T>;
export function sendMessage(message: unknown): Promise<unknown> {
  if (IS_DEV) return Promise.resolve(undefined);
  return chrome.runtime.sendMessage(sanitizeForChromeMessage(message));
}





export function sendMessageToTab<K extends MessageType>(
tabId: number,
message: {type: K;} & MessageRequest<K>)
: Promise<MessageResponse<K>>;
export function sendMessageToTab<T = unknown>(
tabId: number,
message: unknown)
: Promise<T>;
export function sendMessageToTab(
tabId: number,
message: unknown)
: Promise<unknown> {
  if (IS_DEV) return Promise.resolve(undefined);
  return chrome.tabs.sendMessage(tabId, sanitizeForChromeMessage(message));
}