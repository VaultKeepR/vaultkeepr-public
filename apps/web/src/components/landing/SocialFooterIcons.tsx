"use client";

import { Github } from "lucide-react";
import { useLocale } from "@/context/LocaleContext";
import { VAULT_KEEPER_FARCASTER_URL, VAULT_KEEPER_GITHUB_URL, VAULT_KEEPER_LINKEDIN_URL, VAULT_KEEPER_MASTODON_URL, VAULT_KEEPER_X_URL } from "@/lib/socialUrls";

function FarcasterLogo({ className }: {className?: string;}) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden fill="currentColor">
      <path d="M18.24.24H5.76C2.5789.24 0 2.8188 0 6v12c0 3.1811 2.5789 5.76 5.76 5.76h12.48c3.1812 0 5.76-2.5789 5.76-5.76V6C24 2.8188 21.4212.24 18.24.24m.8155 17.1662v.504c.2868-.0256.5458.1905.5439.479v.5688h-5.1437v-.5688c-.0019-.2885.2576-.5047.5443-.479v-.504c0-.22.1525-.402.358-.458l-.0095-4.3645c-.1589-1.7366-1.6402-3.0979-3.4435-3.0979-1.8038 0-3.2846 1.3613-3.4435 3.0979l-.0096 4.3578c.2276.0424.5318.2083.5395.4648v.504c.2863-.0256.5457.1905.5438.479v.5688H4.3915v-.5688c-.0019-.2885.2575-.5047.5438-.479v-.504c0-.2529.2011-.4548.4536-.4724v-7.895h-.4905L4.2898 7.008l2.6405-.0005V5.0419h9.9495v1.9656h2.8219l-.6091 2.0314h-.4901v7.8949c.2519.0177.453.2195.453.4724" />
    </svg>);
}

function MastodonLogo({ className }: {className?: string;}) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden fill="currentColor">
      <path d="M23.268 5.313c-.35-2.578-2.617-4.61-5.304-5.004C17.51.242 15.792 0 11.813 0h-.03c-3.98 0-4.835.242-5.288.309C3.882.692 1.496 2.518.917 5.127.64 6.412.61 7.837.661 9.143c.074 1.874.088 3.745.26 5.611.118 1.24.325 2.47.62 3.68.55 2.237 2.777 4.098 4.96 4.857 2.336.792 4.849.923 7.256.38.265-.061.527-.132.786-.213.585-.184 1.27-.39 1.774-.753a.057.057 0 0 0 .023-.043v-1.809a.052.052 0 0 0-.02-.041.053.053 0 0 0-.046-.01 20.282 20.282 0 0 1-4.709.545c-2.73 0-3.463-1.284-3.674-1.818a5.593 5.593 0 0 1-.319-1.433.053.053 0 0 1 .066-.054c1.517.363 3.072.546 4.632.546.376 0 .75 0 1.125-.01 1.57-.044 3.224-.124 4.768-.422.038-.008.077-.015.11-.024 2.435-.464 4.753-1.92 4.989-5.604.008-.145.03-1.52.03-1.67.002-.512.167-3.63-.024-5.545zm-3.748 9.195h-2.561V8.29c0-1.309-.55-1.976-1.67-1.976-1.23 0-1.846.79-1.846 2.35v3.403h-2.546V8.663c0-1.56-.617-2.35-1.848-2.35-1.112 0-1.668.668-1.67 1.977v6.218H4.822V8.102c0-1.31.337-2.35 1.011-3.12.696-.77 1.608-1.164 2.74-1.164 1.311 0 2.302.5 2.962 1.498l.638 1.06.638-1.06c.66-.999 1.65-1.498 2.96-1.498 1.13 0 2.043.395 2.74 1.164.675.77 1.012 1.81 1.012 3.12z" />
    </svg>);
}

function XLogo({ className }: {className?: string;}) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden fill="currentColor">
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>);

}

function LinkedInLogo({ className }: {className?: string;}) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden fill="currentColor">
      <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 1 1 0-4.124 2.062 2.062 0 0 1 0 4.124zM7.119 20.452H3.554V9h3.565v11.452z" />
    </svg>);

}

const linkBase =
"inline-flex h-10 w-10 items-center justify-center rounded-xl border transition-all hover:opacity-[0.96] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vk-border-focus)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--vk-bg)]";

export function SocialFooterIcons() {
  const { t } = useLocale();
  const linkStyle = {
    borderColor: "var(--vk-border)",
    background: "rgba(26, 18, 18, 0.65)",
    color: "var(--vk-text-muted)"
  };

  return (
    <div className="flex items-center justify-center sm:justify-start gap-2 sm:gap-3 mt-4">
      <a
        href={VAULT_KEEPER_GITHUB_URL}
        target="_blank"
        rel="noopener noreferrer"
        className={linkBase}
        style={linkStyle}
        aria-label={t("landing.footerSocialGithubAria")}>
        <Github className="w-[1.35rem] h-[1.35rem] shrink-0" strokeWidth={2} />
      </a>
      <a
        href={VAULT_KEEPER_X_URL}
        target="_blank"
        rel="noopener noreferrer"
        className={linkBase}
        style={linkStyle}
        aria-label={t("landing.footerSocialXAria")}>
        <XLogo className="w-[1.125rem] h-[1.125rem] shrink-0" />
      </a>
      <a
        href={VAULT_KEEPER_LINKEDIN_URL}
        target="_blank"
        rel="noopener noreferrer"
        className={linkBase}
        style={linkStyle}
        aria-label={t("landing.footerSocialLinkedinAria")}>
        <LinkedInLogo className="w-[1.125rem] h-[1.125rem] shrink-0" />
      </a>
      <a
        href={VAULT_KEEPER_MASTODON_URL}
        target="_blank"
        rel="me noopener noreferrer"
        className={linkBase}
        style={linkStyle}
        aria-label={t("landing.footerSocialMastodonAria")}>
        <MastodonLogo className="w-[1.125rem] h-[1.125rem] shrink-0" />
      </a>
      <a
        href={VAULT_KEEPER_FARCASTER_URL}
        target="_blank"
        rel="noopener noreferrer"
        className={linkBase}
        style={linkStyle}
        aria-label={t("landing.footerSocialFarcasterAria")}>
        <FarcasterLogo className="w-[1.125rem] h-[1.125rem] shrink-0" />
      </a>
    </div>);

}