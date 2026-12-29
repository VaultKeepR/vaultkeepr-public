export const DOCUMENT_CORP = "same-site";
export const VAULT_PERMISSIONS_POLICY =
  "camera=(), microphone=(), geolocation=(), publickey-credentials-get=(self)";
export const CONTENT_SIGNAL =
  "search=yes,ai-train=yes,ai-input=yes,use=reference";

export function createCspNonce(): string {
  const nonceBytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...nonceBytes));
}

export function buildCsp(
  nonce: string,
  isDev: boolean = process.env.NODE_ENV !== "production"
): string {
  const scriptSrc = isDev ?
  `script-src 'self' 'nonce-${nonce}' 'unsafe-eval'` :
  `script-src 'self' 'nonce-${nonce}' 'wasm-unsafe-eval'`;

  const directives = [
  "default-src 'self'",
  scriptSrc,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "img-src 'self' data: https: blob:",
  "font-src 'self' data: https://fonts.gstatic.com",
  "connect-src 'self' https: wss: blob:",
  "frame-src 'self' https:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'"];

  return directives.join("; ");
}
