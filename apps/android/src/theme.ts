import { createContext, useContext, useMemo } from "react";





export type ThemeMode = "dark" | "light";

export type ThemePalette = {
  bg: string;
  bgSubtle: string;
  surface: string;
  surfaceHover: string;
  surfaceActive: string;
  border: string;
  borderFocus: string;
  text: string;
  textMuted: string;
  accent: string;
  accentHover: string;
  accentGlow: string;
  accentSoft: string;
  destructive: string;
  success: string;
  warning: string;
  placeholder: string;
  inputBg: string;
};

export const darkPalette: ThemePalette = {
  bg: "#080505",
  bgSubtle: "#0f0a0a",
  surface: "#131010",
  surfaceHover: "#1c1414",
  surfaceActive: "#241a1a",
  border: "rgba(255, 255, 255, 0.08)",
  borderFocus: "rgba(227, 106, 100, 0.5)",
  text: "#ffffff",
  textMuted: "#b5a8a8",
  accent: "#E36A64",
  accentHover: "#f06a6a",
  accentGlow: "rgba(227,106,100,0.25)",
  accentSoft: "rgba(227,106,100,0.12)",
  destructive: "#e04a4a",
  success: "#4ade80",
  warning: "#facc15",
  placeholder: "rgba(181, 168, 168, 0.35)",
  inputBg: "rgba(255, 255, 255, 0.04)"
};

export const lightPalette: ThemePalette = {
  bg: "#f6f3f0",
  bgSubtle: "#efeae5",
  surface: "#ffffff",
  surfaceHover: "#f2eded",
  surfaceActive: "#eae4df",
  border: "rgba(20, 10, 10, 0.1)",
  borderFocus: "rgba(227, 106, 100, 0.5)",
  text: "#1c1414",
  textMuted: "#6d5f5f",
  accent: "#d94a4a",
  accentHover: "#c03f3f",
  accentGlow: "rgba(217,74,74,0.2)",
  accentSoft: "rgba(217,74,74,0.1)",
  destructive: "#d64040",
  success: "#16a34a",
  warning: "#b45309",
  placeholder: "rgba(109, 95, 95, 0.4)",
  inputBg: "rgba(20, 10, 10, 0.04)"
};

const THEME_STORAGE_KEY = "vk_theme_mode";



let activePalette: ThemePalette = darkPalette;

export function getActivePalette(): ThemePalette {
  return activePalette;
}
function setActivePalette(p: ThemePalette): void {
  activePalette = p;
}

export const C: ThemePalette = new Proxy({} as ThemePalette, {
  get(_t, prop: string) {
    return (activePalette as Record<string, unknown>)[prop];
  }
});

export const R = {
  sm: 12,
  md: 16,
  lg: 16,
  pill: 999
} as const;

export const motion = {
  duration: 180,
  durationMd: 200,
  durationSlow: 380
} as const;

export const shadows = {
  logo: {
    shadowColor: "#d44d4d",
    shadowOffset: { width: 0, height: 4 } as const,
    shadowOpacity: 0.42,
    shadowRadius: 14,
    elevation: 10
  },
  header: {
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 } as const,
    shadowOpacity: 0.22,
    shadowRadius: 8,
    elevation: 4
  },
  card: {
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 } as const,
    shadowOpacity: 0.18,
    shadowRadius: 6,
    elevation: 3
  },
  primaryBtn: {
    shadowColor: "#d44d4d",
    shadowOffset: { width: 0, height: 2 } as const,
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 6
  }
} as const;

export const Glass = {
  bgCard: "rgba(255,255,255,0.03)",
  bgCardRecommended: "rgba(16,185,129,0.06)",
  bgCardGhost: "rgba(255,255,255,0.025)",
  borderCard: "rgba(255,255,255,0.08)",
  borderRecommended: "rgba(16,185,129,0.22)",
  borderGhost: "rgba(255,255,255,0.06)",
  glowAccent: "rgba(227,106,100,0.22)",
  green: "#34d399",
  greenBg: "rgba(16,185,129,0.1)",
  greenBorder: "rgba(16,185,129,0.2)",
  greenGlow: "rgba(16,185,129,0.06)",
  blue: "#60a5fa",
  blueBg: "rgba(59,130,246,0.1)",
  blueBorder: "rgba(59,130,246,0.2)",
  blueGlow: "rgba(59,130,246,0.06)",
  purple: "#c4b5fd",
  purpleBg: "rgba(168,85,247,0.12)",
  purpleBorder: "rgba(168,85,247,0.3)"
} as const;


interface ThemeContextValue {
  mode: ThemeMode;
  isDark: boolean;
  palette: ThemePalette;
  setMode: (m: ThemeMode) => void;
  toggle: () => void;
  loaded: boolean;
}

const ThemeContext = createContext<ThemeContextValue>({
  mode: "dark",
  isDark: true,
  palette: darkPalette,
  setMode: () => {},
  toggle: () => {},
  loaded: false
});


export { ThemeContext };

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}




export function useThemedStyles<T extends Record<string, unknown>>(factory: () => T): T {
  const { palette } = useContext(ThemeContext);

  return useMemo(() => factory(), [palette]);
}

export { setActivePalette, THEME_STORAGE_KEY };