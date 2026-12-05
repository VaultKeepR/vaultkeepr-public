import { CircleHelp } from "lucide-react";

export function FragmentHint({ text }: {text: string;}) {
  return (
    <button
      type="button"
      title={text}
      aria-label={text}
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 2,
        border: "none",
        background: "transparent",
        cursor: "help",
        color: "var(--vk-text-muted)",
        flexShrink: 0,
        borderRadius: 4
      }}>
      <CircleHelp size={15} strokeWidth={2} aria-hidden />
    </button>);

}