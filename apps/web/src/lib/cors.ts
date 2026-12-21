




const ALLOWED_ORIGINS = new Set([
"https://app.vaultkeepr.xyz",
"https://vault.vaultkeepr.xyz",
"https://cloud.vaultkeepr.xyz",
"https://secret.vaultkeepr.xyz",
"https://vaultkeepr.xyz",
"https://www.vaultkeepr.xyz"]
);


if (process.env.NODE_ENV === "development") {
  ALLOWED_ORIGINS.add("http://localhost:3000");
  ALLOWED_ORIGINS.add("http://localhost:3001");
}






export function getCorsHeaders(requestOrigin: string | null): Record<string, string> {

  const isExtension = requestOrigin?.startsWith("chrome-extension://");
  const allowed = requestOrigin && (ALLOWED_ORIGINS.has(requestOrigin) || isExtension);

  return {
    "Access-Control-Allow-Origin": allowed ? requestOrigin! : "https://app.vaultkeepr.xyz",
    "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Vary": "Origin"
  };
}





export function isValidWalletAddress(addr: string): boolean {
  return /^0x[0-9a-fA-F]{40}$/.test(addr);
}




export function normalizeAndValidateAddress(addr: string): string {
  const normalized = (addr || "").trim().toLowerCase();
  if (!normalized || !isValidWalletAddress(normalized)) return "";
  return normalized;
}