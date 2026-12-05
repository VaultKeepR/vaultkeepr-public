










export function normalizeIban(iban: string): string {
  return (iban || "").replace(/[^A-Za-z0-9]/g, "").toUpperCase();
}





export function formatIban(iban: string): string {
  const clean = normalizeIban(iban);
  return clean.replace(/(.{4})(?=.)/g, "$1 ").trim();
}





export function isValidIban(iban: string): boolean {
  const clean = normalizeIban(iban);
  if (clean.length < 15 || clean.length > 34) return false;

  const rearranged = clean.slice(4) + clean.slice(0, 4);

  let remainder = 0;
  for (const ch of rearranged) {
    const code = ch >= "A" && ch <= "Z" ? ch.charCodeAt(0) - 55 : Number(ch);
    remainder = (remainder * 100 + code) % 97;
  }
  return remainder === 1;
}




export function normalizeBic(bic: string): string {
  return (bic || "").replace(/[^A-Za-z0-9]/g, "").toUpperCase();
}




export function isValidBic(bic: string): boolean {
  const clean = normalizeBic(bic);
  return clean.length === 8 || clean.length === 11;
}




export function normalizeRoutingNumber(routing: string): string {
  return (routing || "").replace(/\D/g, "");
}