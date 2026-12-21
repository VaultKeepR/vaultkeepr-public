"use client";

import { extractDomain, getAvatarColor, getInitial, getSiteIcon } from "@vaultkeepr/site-icons";

export interface SiteAvatarProps {
  url?: string;
  title: string;
  size?: number;
  testId?: string;
}

/**
 * Bundled site icon with the colored-initial fallback.
 * Icons come from the committed local bundle; no network request is made.
 */
export function SiteAvatar({ url, title, size = 32, testId }: SiteAvatarProps) {
  const icon = url ? getSiteIcon(url) : null;
  const radius = Math.max(4, Math.round(size * 0.125));

  if (icon) {
    const padding = Math.max(3, Math.round(size * 0.16));
    return (
      <span
        data-testid={testId}
        data-site-icon={icon.slug}
        aria-hidden="true"
        className="flex shrink-0 items-center justify-center overflow-hidden"
        style={{
          width: size,
          height: size,
          borderRadius: radius,
          backgroundColor: "#ffffff",
          border: "1px solid rgba(148, 163, 184, 0.35)",
          padding
        }}
      >
        <svg
          viewBox={icon.viewBox}
          width={size - padding * 2}
          height={size - padding * 2}
          aria-hidden="true"
          focusable="false"
          style={{ display: "block", width: "100%", height: "100%" }}
        >
          {icon.parts.map((part, index) => (
            <path key={index} d={part.d} fill={part.fill} />
          ))}
        </svg>
      </span>
    );
  }

  const domain = url ? extractDomain(url) : "";
  const color = url ? getAvatarColor(domain) : "#6B7280";
  const letter = getInitial(title);
  return (
    <span
      data-testid={testId}
      data-site-icon="fallback"
      aria-hidden="true"
      className="flex shrink-0 items-center justify-center font-semibold uppercase"
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        backgroundColor: `${color}14`,
        color,
        fontSize: Math.max(10, Math.round(size * 0.5))
      }}
    >
      {letter}
    </span>
  );
}

export default SiteAvatar;
