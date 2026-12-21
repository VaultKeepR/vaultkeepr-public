
export function getPublicSecurityEmail(): string | undefined {
  const v = process.env.NEXT_PUBLIC_SECURITY_EMAIL?.trim();
  if (!v || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return undefined;
  return v;
}