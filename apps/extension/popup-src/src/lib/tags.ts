export interface TagColor {
  bg: string;
  text: string;
  border: string;
}

const TAG_PALETTE: TagColor[] = [
{ bg: "rgba(59, 130, 246, 0.1)", text: "#3b82f6", border: "#3b82f6" },
{ bg: "rgba(16, 185, 129, 0.1)", text: "#10b981", border: "#10b981" },
{ bg: "rgba(245, 158, 11, 0.1)", text: "#f59e0b", border: "#f59e0b" },
{ bg: "rgba(239, 68, 68, 0.1)", text: "#ef4444", border: "#ef4444" },
{ bg: "rgba(139, 92, 246, 0.1)", text: "#8b5cf6", border: "#8b5cf6" },
{ bg: "rgba(236, 72, 153, 0.1)", text: "#ec4899", border: "#ec4899" },
{ bg: "rgba(6, 182, 212, 0.1)", text: "#06b6d4", border: "#06b6d4" },
{ bg: "rgba(249, 115, 22, 0.1)", text: "#f97316", border: "#f97316" }];


export function getTagColor(tag: string): TagColor {
  if (!tag) return TAG_PALETTE[0];
  let hash = 0;
  for (let i = 0; i < tag.length; i++) {
    hash = tag.charCodeAt(i) + ((hash << 5) - hash);
  }
  const index = Math.abs(hash) % TAG_PALETTE.length;
  return TAG_PALETTE[index];
}




export function getTagHexColor(tag: string): string {
  return getTagColor(tag).text;
}




export const TAG_COLORS: Record<string, string> = {
  banking: "#f59e0b",
  social: "#3b82f6",
  email: "#8b5cf6",
  shopping: "#ec4899",
  dev: "#10b981",
  gaming: "#ef4444",
  streaming: "#f97316",
  cloud: "#06b6d4",
  education: "#6366f1",
  health: "#22c55e",
  travel: "#14b8a6",
  government: "#64748b",
  crypto: "#a855f7",
  news: "#78716c",
  work: "#0ea5e9",
  other: "#94a3b8"
};