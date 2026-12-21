import { describe, expect, it } from "vitest";
import { claimStatus, type ClaimInfoView, type ClaimStatusMessages } from "@/lib/legacyClaimStatus";

const messages: ClaimStatusMessages = {
  claimed: "This legacy has already been opened by its first heir.",
  notActive: "No legacy has been armed for this account.",
  notBeneficiary: "This link does not concern you.",
  ownAccountShort: "Claim from your own account first, then open your part here.",
  claimable: "You can claim now.",
  waiting: "You can claim in {days} days.",
};

const base: ClaimInfoView = {
  configured: true,
  active: true,
  claimed: false,
  isBeneficiary: true,
  isClaimable: false,
  daysRemaining: 12,
};

describe("claim status", () => {
  it("refuses a link that designates an account other than this one", () => {
    expect(claimStatus({ ...base, isBeneficiary: false }, true, messages)).toEqual({
      tone: "warn",
      text: messages.notBeneficiary,
    });
  });

  it("refuses when no legacy is armed on this chain", () => {
    expect(claimStatus({ ...base, configured: false, active: false, isClaimable: false }, true, messages)).toEqual({
      tone: "warn",
      text: messages.notActive,
    });
    expect(claimStatus({ ...base, active: false }, true, messages)?.text).toBe(messages.notActive);
  });

  it("says the claim is not open yet, instead of offering the button", () => {
    const status = claimStatus(base, true, messages);
    expect(status).toEqual({ tone: "warn", text: "You can claim in 12 days." });
    expect(messages.claimable).not.toBe(status?.text);
  });

  it("offers the claim once the delay has elapsed", () => {
    expect(claimStatus({ ...base, isClaimable: true, daysRemaining: 0 }, true, messages)).toEqual({
      tone: "ok",
      text: messages.claimable,
    });
  });

  it("explains an heir designated with their own address", () => {
    expect(claimStatus(base, false, messages)).toEqual({ tone: "ok", text: messages.ownAccountShort });
  });

  it("reports the first claim on a legacy", () => {
    expect(claimStatus({ ...base, claimed: true }, true, messages)).toEqual({
      tone: "warn",
      text: messages.claimed,
    });
  });

  it("shows nothing until the on-chain state is known", () => {
    expect(claimStatus(null, true, messages)).toBeNull();
  });
});
