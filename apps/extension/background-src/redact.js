export function redactAddress(addr) {
  if (!addr) return "<none>";
  const s = String(addr);
  if (s.length < 4) return "<redacted>";
  return "***" + s.slice(-4);
}

export function redactSignature(sig) {
  if (!sig) return "<none>";
  const s = String(sig);
  if (s.length < 4) return "<redacted>";
  return s.slice(0, 4) + "***";
}


export function redactCid(cid) {
  if (!cid) return "<none>";
  const s = String(cid);
  if (s.length < 8) return "<redacted>";
  return s.slice(0, 4) + "…" + s.slice(-4);
}


export function redactSecret(secret) {
  if (!secret) return "<none>";
  const s = String(secret);
  if (s.length < 4) return "<redacted>";
  return s.slice(0, 2) + "***";
}