export function ColoredPassword({ text, masked, className }: {text: string;masked?: boolean;className?: string;}) {
  if (masked) {
    return <span className={className}>••••••••••</span>;
  }

  if (!text) return <span className={className}>—</span>;

  const parts = text.split("").map((char, i) => {
    let color = "inherit";
    if (/[0-9]/.test(char)) {
      color = "#10b981";
    } else if (/[^a-zA-Z0-9]/.test(char)) {
      color = "#f59e0b";
    }
    return (
      <span key={i} style={{ color }}>
        {char}
      </span>);

  });

  return <span className={className}>{parts}</span>;
}