"use client";

import { passwordSegments, type PasswordSegmentKind } from "./detailHelpers";

const PASSWORD_MASK = "********";

const segmentClass: Record<PasswordSegmentKind, string> = {
  lower: "text-vk-text",
  upper: "text-vk-muted",
  digit: "text-vk-warning",
  symbol: "text-vk-accent"
};

export function ColoredPassword({ password, revealed }: { password: string; revealed: boolean }) {
  const value = typeof password === "string" ? password : "";
  if (!revealed) {
    return (
      <span data-testid="detail-password-value" className="whitespace-pre-wrap break-all font-mono text-vk-text">
        {PASSWORD_MASK}
      </span>
    );
  }
  return (
    <span data-testid="detail-password-value" className="whitespace-pre-wrap break-all font-mono">
      {passwordSegments(value).map((segment, index) => (
        <span key={`${index}-${segment.chunk}`} className={segmentClass[segment.kind]}>
          {segment.chunk}
        </span>
      ))}
    </span>
  );
}
