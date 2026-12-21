import type { Locale, Translations } from "@vaultkeepr/i18n";

/** Only these namespaces are consumed by the public client components. */
export const PUBLIC_MESSAGE_NAMESPACES = [
  "landing",
  "socialProof",
  "premiumPage",
  "downloadPage"
] as const;

type PublicNamespace = typeof PUBLIC_MESSAGE_NAMESPACES[number];
export type PublicMessages = {
  readonly [Namespace in PublicNamespace]?: Readonly<Translations[Namespace]>;
};
export type PublicLocaleMessages = Readonly<Partial<Record<Locale, PublicMessages>>>;

/**
 * Copy the public namespaces without freezing or mutating the full dictionary.
 *
 * `fallback` is merged underneath `translations` on the SERVER so the client
 * never imports the full English dictionary: that import pulled all 103 KB of
 * translations into a shared client chunk, while the four public namespaces
 * are 20 KB.
 */
export function pickPublicMessages(
  translations: Translations,
  fallback?: Translations
): PublicMessages {
  return Object.freeze(Object.fromEntries(
    PUBLIC_MESSAGE_NAMESPACES.map((namespace) => [
      namespace,
      Object.freeze({
        ...(fallback?.[namespace] ?? {}),
        ...translations[namespace]
      })
    ])
  )) as PublicMessages;
}

function messageAt(messages: unknown, key: string): unknown {
  let value = messages;
  for (const part of key.split(".")) {
    value = (value as Record<string, unknown> | undefined)?.[part];
    if (value === undefined) break;
  }
  return value;
}

/** Resolve from this render's serialized messages, never a mutable registry. */
export function translatePublic(
  locale: Locale,
  messages: PublicLocaleMessages | undefined,
  key: string,
  params?: Record<string, string | number>
): string {
  const value = messageAt(messages?.[locale], key);
  let result = typeof value === "string" ? value : key;
  if (params) {
    for (const [name, value] of Object.entries(params)) {
      const substituted = String(value);
      result = result
        .replace(`{{${name}}}`, () => substituted)
        .replace(`{${name}}`, () => substituted);
    }
  }
  return result;
}
