/** Public website origin serving user-facing pages (/legacy/..., /vault, /sso/...). */
export function getSiteOrigin(): string {
  const configured =
    typeof window !== "undefined"
      ? (window as unknown as { VAULT_SITE_URL?: string }).VAULT_SITE_URL
      : undefined;
  return (configured || "https://vaultkeepr.xyz").replace(/\/+$/, "");
}
