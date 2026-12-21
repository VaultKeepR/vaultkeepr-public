export function thresholdOptions(total: number): number[] {
  const options: number[] = [];
  for (let threshold = 2; threshold <= total - 1; threshold += 1) {
    options.push(threshold);
  }
  return options;
}

export function shardFileName(i: number, total: number, date: string): string {
  return `vaultkeepr-shard-${i + 1}-of-${total}-${date}.txt`;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

const HEX_RE = /^(0x)?([0-9a-fA-F]{2})+$/;

export function parseShardInput(text: string): Uint8Array | null {
  const cleaned = text.replace(/\s+/g, "");
  if (!cleaned) return null;
  if (HEX_RE.test(cleaned)) {
    const hex = cleaned.startsWith("0x") ? cleaned.slice(2) : cleaned;
    const bytes = new Uint8Array(hex.length / 2);
    for (let i = 0; i < bytes.length; i += 1) bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
    return bytes;
  }
  const marker = cleaned.indexOf(";base64,");
  const base64 = cleaned.startsWith("data:") && marker >= 0 ? cleaned.slice(marker + 8) : cleaned;
  try {
    const binary = atob(base64);
    if (binary.length === 0) return null;
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}
