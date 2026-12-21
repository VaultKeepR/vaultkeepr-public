export function sanitizeLogText(value: unknown, max = 120): string {
  const text = typeof value === "string" ? value : String(value ?? "");
  let result = "";
  for (let i = 0; i < text.length && result.length < max; i += 1) {
    const code = text.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) {
      if (!result.endsWith(" ")) result += " ";
    } else {
      result += text[i];
    }
  }
  return result.slice(0, max);
}
