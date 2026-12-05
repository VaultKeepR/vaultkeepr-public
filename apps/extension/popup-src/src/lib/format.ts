export function formatExpiryMMAA(val: string): string {
  const d = String(val || "").replace(/\D/g, "").slice(0, 4);
  if (d.length <= 2) return d;
  return d.slice(0, 2) + "/" + d.slice(2);
}

export function formatBirthDateJJMMAAAA(val: string): string {
  const d = String(val || "").replace(/\D/g, "").slice(0, 8);
  if (d.length <= 2) return d;
  if (d.length <= 4) return d.slice(0, 2) + "/" + d.slice(2);
  return d.slice(0, 2) + "/" + d.slice(2, 4) + "/" + d.slice(4);
}

export function formatTotp(code: string): string {
  if (!code || code === "—" || code.length !== 6 || !/^\d{6}$/.test(code))
  return code;
  return code.slice(0, 3) + " " + code.slice(3);
}