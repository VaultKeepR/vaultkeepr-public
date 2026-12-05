/**
 * Starter presets for the agent-mandate screen (shared by the Android and iOS
 * apps, never duplicated).
 *
 * A preset bundles one or more allowlist rules for a single vault entry: the
 * binary the agent may run plus, for the HTTP broker, the domains it may reach.
 * Picking a preset fills the manual fields; "manual" keeps the free-text path.
 */

import type { AgentMandateAllowedCommand } from "./agent-mandate";
import { urlMatchesAllowedPrefixes } from "./agent-url-allowlist";

/** One binary a preset authorizes, with its optional constraints. */
export interface AgentMandatePresetCommand {
  bin: string;
  argvPrefix?: string[];
  allowedUrlPrefixes?: string[];
}

export interface AgentMandatePreset {
  /** Stable id; the mobile screen keys its selection on it. */
  id: string;
  /** Human label, a product name where relevant (not translated). */
  label: string;
  /** One or more allowlist rules the preset adds for the selected entry. */
  commands: AgentMandatePresetCommand[];
}

/** Preset id escaping to the free-text fields; never a real preset. */
export const AGENT_MANDATE_MANUAL_PRESET_ID = "manual";

/** Product domains the HTTP broker is limited to for the API presets. */
const GITHUB_API = "https://api.github.com";
const OPENAI_API = "https://api.openai.com";
const ANTHROPIC_API = "https://api.anthropic.com";
const STRIPE_API = "https://api.stripe.com";
const SLACK_API = "https://slack.com";
const NOTION_API = "https://api.notion.com";
const TELEGRAM_API = "https://api.telegram.org";
const SENDGRID_API = "https://api.sendgrid.com";

export const AGENT_MANDATE_PRESETS: readonly AgentMandatePreset[] = [
  {
    id: "github",
    label: "GitHub",
    commands: [
      { bin: "gh" },
      { bin: "vaultkeepr-agent-http", allowedUrlPrefixes: [GITHUB_API] }
    ]
  },
  {
    id: "ai-apis",
    label: "AI APIs",
    commands: [
      {
        bin: "vaultkeepr-agent-http",
        allowedUrlPrefixes: [OPENAI_API, ANTHROPIC_API]
      }
    ]
  },
  {
    id: "cloudflare",
    label: "Cloudflare",
    commands: [{ bin: "wrangler" }]
  },
  {
    id: "stripe",
    label: "Stripe",
    commands: [
      { bin: "vaultkeepr-agent-http", allowedUrlPrefixes: [STRIPE_API] }
    ]
  },
  {
    id: "aws",
    label: "AWS",
    commands: [{ bin: "aws" }]
  },
  {
    id: "google-cloud",
    label: "Google Cloud",
    commands: [{ bin: "gcloud" }]
  },
  {
    id: "slack",
    label: "Slack",
    commands: [
      { bin: "vaultkeepr-agent-http", allowedUrlPrefixes: [SLACK_API] }
    ]
  },
  {
    id: "notion",
    label: "Notion",
    commands: [
      { bin: "vaultkeepr-agent-http", allowedUrlPrefixes: [NOTION_API] }
    ]
  },
  {
    id: "telegram",
    label: "Telegram",
    commands: [
      { bin: "vaultkeepr-agent-http", allowedUrlPrefixes: [TELEGRAM_API] }
    ]
  },
  {
    id: "sendgrid",
    label: "SendGrid",
    commands: [
      { bin: "vaultkeepr-agent-http", allowedUrlPrefixes: [SENDGRID_API] }
    ]
  }
];

export function getAgentMandatePreset(
  id: string
): AgentMandatePreset | undefined {
  return AGENT_MANDATE_PRESETS.find((preset) => preset.id === id);
}

/**
 * Normalised origin (`scheme://host[:port]`) of an entry URL, used as the
 * default `allowedUrlPrefixes` value when issuing a mandate. The scheme is
 * kept when the entry carries one, `https` is assumed otherwise; the path and
 * the query are dropped. Returns `null` for an empty or unusable URL, so the
 * caller can fall back to the manual / no-restriction path.
 *
 * Local only: this never resolves a host over the network.
 */
export function entryUrlOrigin(rawUrl: string | undefined): string | null {
  const trimmed = rawUrl?.trim();
  if (!trimmed) return null;
  try {
    const hasScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed);
    const url = new URL(hasScheme ? trimmed : `https://${trimmed}`);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (!url.hostname) return null;
    return `${url.protocol}//${url.host}`;
  } catch {
    return null;
  }
}

/**
 * Splits the free-text URL-prefix field (whitespace or comma separated) into
 * a prefix list. Blank input means "no restriction", exactly like an absent
 * `allowedUrlPrefixes`: `undefined`, never an empty array.
 */
export function parseUrlPrefixInput(
  raw: string | undefined
): string[] | undefined {
  if (!raw) return undefined;
  const parts = raw
    .split(/[\s,]+/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
  if (parts.length === 0) return undefined;
  return [...new Set(parts)];
}

/** Appends `extra` prefixes to `base`, keeping order and uniqueness. */
export function mergeUrlPrefixes(
  base: readonly string[] | undefined,
  extra: readonly string[]
): string[] {
  const merged = [...(base ?? [])];
  for (const prefix of extra) {
    if (!merged.includes(prefix)) merged.push(prefix);
  }
  return merged;
}

/**
 * `true` when the entry's own service URL is inside the final prefixes of its
 * rules. An entry with no URL, or rules without any prefix, never mismatches
 * (no restriction still works).
 */
export function entryUrlMatchesPrefixes(
  rawUrl: string | undefined,
  prefixes: readonly string[]
): boolean {
  if (prefixes.length === 0) return true;
  const origin = entryUrlOrigin(rawUrl);
  if (origin === null) return true;
  return urlMatchesAllowedPrefixes(origin, prefixes);
}

/**
 * Expands a preset into concrete allowlist rules for one entry, or `null` when
 * the id is not a known preset (the caller decides how to refuse).
 */
export function presetCommandsForEntry(
  presetId: string,
  entryId: string
): AgentMandateAllowedCommand[] | null {
  const preset = getAgentMandatePreset(presetId);
  if (!preset) return null;
  return preset.commands.map((command) => ({
    entryId,
    bin: command.bin,
    ...(command.argvPrefix === undefined
      ? {}
      : { argvPrefix: [...command.argvPrefix] }),
    ...(command.allowedUrlPrefixes === undefined
      ? {}
      : { allowedUrlPrefixes: [...command.allowedUrlPrefixes] })
  }));
}
