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
  { bg: "rgba(249, 115, 22, 0.1)", text: "#f97316", border: "#f97316" }
];

export function getTagColor(tag: string): TagColor {
  if (!tag) return TAG_PALETTE[0];
  let hash = 0;
  for (let i = 0; i < tag.length; i++) {
    hash = tag.charCodeAt(i) + ((hash << 5) - hash);
  }
  const index = Math.abs(hash) % TAG_PALETTE.length;
  return TAG_PALETTE[index];
}
