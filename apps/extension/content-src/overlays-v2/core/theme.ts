














export type ThemeVariant = "dark" | "light";

function readThemeVariant(): ThemeVariant {
  if (typeof document !== "undefined") {
    const attr = document.documentElement.getAttribute("data-theme");
    if (attr === "light") return "light";
    if (attr === "system" && window.matchMedia?.("(prefers-color-scheme: light)").matches) {
      return "light";
    }
  }
  return "dark";
}

const darkTheme = {

  bg: "rgba(13, 8, 8, 0.96)",
  bgGradient: "linear-gradient(165deg,#1c1414 0%,#131010 55%,#1a1212 100%)",
  surface: "#131010",
  surfaceHover: "#1c1414",
  surfaceActive: "#241a1a",
  inputBg: "rgba(255, 255, 255, 0.04)",
  glass: "rgba(20, 14, 14, 0.85)",


  border: "rgba(255, 255, 255, 0.08)",
  borderStrong: "rgba(255, 255, 255, 0.15)",
  borderFocus: "rgba(212, 77, 77, 0.5)",


  text: "#ffffff",
  textMuted: "#b5a8a8",
  textDim: "rgba(181, 168, 168, 0.7)",
  placeholder: "rgba(181, 168, 168, 0.35)",


  accent: "#e55757",
  accentHover: "#f06a6a",
  accentSoft: "rgba(229, 87, 87, 0.18)",
  accentSoftSoft: "rgba(229, 87, 87, 0.12)",
  accentBorder: "rgba(229, 87, 87, 0.45)",
  accentGlow: "0 0 24px rgba(229, 87, 87, 0.25)",
  destructive: "#ef4444",


  success: "#16a34a",
  danger: "#dc2626",
  warning: "#ea580c",
  info: "#2563eb",
  amber: "#fbbf24",


  shadow: "0 12px 40px rgba(0, 0, 0, 0.55), 0 0 0 1px rgba(255, 255, 255, 0.04)",
  shadowSm: "0 4px 12px rgba(0, 0, 0, 0.35)",
  shadowGlow: "0 0 24px rgba(229, 87, 87, 0.25)",
  shadowLg: "0 24px 64px rgba(0, 0, 0, 0.65), 0 0 0 1px rgba(255, 255, 255, 0.06)",


  radius: 18,
  radiusSm: 14,
  radiusPill: 999,


  fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
  fontSize: 13,
  fontSizeSm: 11,
  fontSizeLg: 14,


  pad: 16,
  padSm: 12,
  padXs: 8,
  gap: 10,


  cardWidth: 320,
  cardWidthWide: 380
} as const;

const lightTheme = {
  ...darkTheme,

  bg: "rgba(250, 247, 245, 0.96)",
  bgGradient: "linear-gradient(165deg,#ffffff 0%,#faf7f5 55%,#f5f0ec 100%)",
  surface: "#ffffff",
  surfaceHover: "#f7f2ef",
  surfaceActive: "#efe7e2",
  inputBg: "rgba(60, 40, 35, 0.025)",
  glass: "rgba(255, 252, 250, 0.85)",


  border: "rgba(60, 40, 35, 0.10)",
  borderStrong: "rgba(60, 40, 35, 0.16)",
  borderFocus: "rgba(212, 77, 77, 0.55)",


  text: "#1c1715",
  textMuted: "#7a6e68",
  textDim: "rgba(122, 110, 104, 0.7)",
  placeholder: "rgba(122, 110, 104, 0.40)",


  accent: "#dc4444",
  accentHover: "#c83a3a",
  accentSoft: "rgba(220, 68, 68, 0.12)",
  accentSoftSoft: "rgba(220, 68, 68, 0.08)",
  accentBorder: "rgba(220, 68, 68, 0.35)",
  accentGlow: "0 0 24px rgba(220, 68, 68, 0.18)",
  destructive: "#d32f2f",


  success: "#2e9e5b",
  danger: "#d32f2f",
  warning: "#ea8c00",
  info: "#2563eb",
  amber: "#ea8c00",


  shadow: "0 12px 40px rgba(60, 40, 35, 0.10), 0 0 0 1px rgba(60, 40, 35, 0.04)",
  shadowSm: "0 4px 12px rgba(60, 40, 35, 0.08)",
  shadowGlow: "0 0 24px rgba(220, 68, 68, 0.18)",
  shadowLg: "0 24px 64px rgba(60, 40, 35, 0.14), 0 0 0 1px rgba(60, 40, 35, 0.06)"
} as const;





export type Theme = { [K in keyof typeof darkTheme]: (typeof darkTheme)[K] extends number ? number : string };

export function getTheme(): Theme {
  return readThemeVariant() === "light" ? lightTheme : darkTheme;
}





export const theme = darkTheme;

export const accentGradient = "linear-gradient(145deg,#e55757,#b73a3a)";

export const easeOut = "cubic-bezier(0.2, 0.8, 0.2, 1)";
export const easeBounce = "cubic-bezier(0.34, 1.56, 0.64, 1)";







export const zIndexHost = 2147483646 as const;
export const zIndexOverlay = 2147483647 as const;

export const focusable = {
  outline: "none",
  boxShadow: "0 0 0 2px rgba(229, 87, 87, 0.35)"
} as const;






export const cardBase: React.CSSProperties = {
  background: theme.bgGradient,
  border: `1px solid ${theme.border}`,
  borderRadius: theme.radius,
  boxShadow: theme.shadow,
  color: theme.text,
  fontFamily: theme.fontFamily,
  fontSize: theme.fontSize,
  boxSizing: "border-box",
  pointerEvents: "auto",
  overflow: "hidden",
  backdropFilter: "blur(20px)",
  WebkitBackdropFilter: "blur(20px)"
};