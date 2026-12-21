// The one decision the heir page shows at the top, kept out of the component so every refusal path is testable.

export interface ClaimInfoView {
  configured: boolean;
  active: boolean;
  claimed: boolean;
  isBeneficiary?: boolean;
  isClaimable: boolean;
  daysRemaining?: number;
}

export interface ClaimStatusMessages {
  claimed: string;
  notActive: string;
  notBeneficiary: string;
  ownAccountShort: string;
  claimable: string;
  waiting: string;
}

export type ClaimStatusTone = "ok" | "warn";

export interface ClaimStatus {
  tone: ClaimStatusTone;
  text: string;
}

function format(template: string, values: Record<string, string>): string {
  return Object.entries(values).reduce((acc, [key, value]) => acc.replace(`{${key}}`, value), template);
}

/**
 * Status line of the heir page.
 *
 * `canSelfClaim` is false when the heir was designated with their own address: the page must then say so plainly
 * instead of showing a claim button that the chain would refuse.
 */
export function claimStatus(
  info: ClaimInfoView | null,
  canSelfClaim: boolean,
  messages: ClaimStatusMessages,
): ClaimStatus | null {
  if (!info) return null;
  if (info.claimed) return { tone: "warn", text: messages.claimed };
  if (!info.configured) return { tone: "warn", text: messages.notActive };
  if (!info.active) return { tone: "warn", text: messages.notActive };
  if (info.isBeneficiary === false) return { tone: "warn", text: messages.notBeneficiary };
  if (!canSelfClaim) return { tone: "ok", text: messages.ownAccountShort };
  if (info.isClaimable) return { tone: "ok", text: messages.claimable };
  return {
    tone: "warn",
    text: format(messages.waiting, { days: String(info.daysRemaining ?? 0) }),
  };
}
