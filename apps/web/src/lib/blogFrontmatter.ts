const ALLOWED_KEYS = new Set([
  "title",
  "description",
  "date",
  "author",
  "tags",
  "modified",
  "lang",
  "translationOf",
  "cover",
  "coverAlt",
  "draft",
  "faq",
  "howTo"
]);
const KEY_RE = /^[A-Za-z][A-Za-z0-9_-]*$/;

function yamlString(value: unknown): string {
  return JSON.stringify(String(value ?? ""));
}

export function serializeBlogFrontmatter(body: Record<string, unknown>): string {
  const lines: string[] = ["---"];
  for (const [key, value] of Object.entries(body)) {
    if (value === undefined || value === null) continue;
    if (!ALLOWED_KEYS.has(key)) continue;
    if (Array.isArray(value)) {
      if (key === "tags") {
        lines.push(`tags: [${value.map((t) => yamlString(t)).join(", ")}]`);
      } else if (value.length > 0 && typeof value[0] === "object" && value[0] !== null) {
        lines.push(`${key}:`);
        for (const item of value) {
          const entries = Object.entries(item as Record<string, unknown>);
          let first = true;
          for (const [prop, propValue] of entries) {
            if (!KEY_RE.test(prop)) continue;
            lines.push(`  ${first ? "- " : "  "}${prop}: ${yamlString(propValue)}`);
            first = false;
          }
        }
      }
    } else if (typeof value === "boolean" || typeof value === "number") {
      lines.push(`${key}: ${String(value)}`);
    } else if (typeof value === "string") {
      lines.push(`${key}: ${yamlString(value)}`);
    }
  }
  lines.push("---");
  return lines.join("\n");
}
