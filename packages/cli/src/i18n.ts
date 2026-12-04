/**
 * Message catalogue for the CLI strings that are not part of a table or a
 * format.
 *
 * The published documentation (README, help text) is English-only — that is
 * the product rule. Every new runtime message therefore ships with an EN+FR
 * entry (both are covered by the CLI test suite); the French catalogue is
 * selected explicitly with `VK_CLI_LANG=fr`.
 */

export type Messages = Record<string, string>;

const EN: Messages = {
  "get.write.done": "value written to {path} (mode 600).",
  "get.write.empty": "this entry has no secret value to write",
  "get.write.conflict": "error: --write cannot be combined with --reveal or --json"
};

const FR: Messages = {
  "get.write.done": "valeur écrite dans {path} (mode 600).",
  "get.write.empty": "cette entrée n’a pas de valeur secrète à écrire",
  "get.write.conflict": "error: --write ne peut pas être combiné avec --reveal ou --json"
};

const CATALOGUES: Record<string, Messages> = { en: EN, fr: FR };

/**
 * English by default — the published CLI is English-only. A French install
 * opts in explicitly with `VK_CLI_LANG=fr`; the POSIX locale variables are
 * NOT consulted, so a host set to French never silently changes the output
 * of a published CLI.
 */
export function detectLocale(env: NodeJS.ProcessEnv = process.env): "en" | "fr" {
  const requested = (env.VK_CLI_LANG ?? "").trim().toLowerCase();
  return requested === "fr" || requested.startsWith("fr_") || requested.startsWith("fr-")
    ? "fr"
    : "en";
}

export function t(
  key: string,
  locale: "en" | "fr" = detectLocale(),
  vars: Record<string, string> = {}
): string {
  const template = CATALOGUES[locale][key] ?? EN[key] ?? key;
  return template.replace(/\{(\w+)\}/g, (_match, name: string) => vars[name] ?? `{${name}}`);
}
