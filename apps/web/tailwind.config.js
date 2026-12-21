
module.exports = {
  content: [
  "./src/**/*.{js,ts,jsx,tsx,mdx}",
  "../../packages/ui/src/**/*.{js,ts,jsx,tsx,mdx}"],

  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-dm-sans)", "ui-sans-serif", "system-ui", "sans-serif"]
      },
      colors: {
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))"
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))"
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))"
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))"
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))"
        },
        vk: {
          bg: "var(--vk-bg)",
          "bg-subtle": "rgb(var(--vk-bg-subtle-rgb) / <alpha-value>)",
          surface: "var(--vk-surface)",
          "surface-hover": "var(--vk-surface-hover)",
          "surface-active": "var(--vk-surface-active)",
          border: "var(--vk-border)",
          "border-focus": "var(--vk-border-focus)",
          text: "rgb(var(--vk-text-rgb) / <alpha-value>)",
          muted: "rgb(var(--vk-text-muted-rgb) / <alpha-value>)",
          soft: "var(--vk-text-soft)",
          accent: "rgb(var(--vk-accent-rgb) / <alpha-value>)",
          "accent-solid": "rgb(var(--vk-accent-solid-rgb) / <alpha-value>)",
          "accent-hover": "var(--vk-accent-hover)",
          "accent-fg": "var(--vk-accent-foreground)",
          "accent-soft": "var(--vk-accent-soft)",
          "success-soft": "color-mix(in srgb, var(--vk-success) 12%, transparent)",
          "warning-soft": "color-mix(in srgb, var(--vk-warning) 12%, transparent)",
          "destructive-soft": "color-mix(in srgb, var(--vk-destructive) 12%, transparent)",
          destructive: "var(--vk-destructive)",
          warning: "var(--vk-warning)",
          success: "var(--vk-success)"
        }
      },
      borderRadius: { vk: "var(--vk-radius)", "vk-sm": "var(--vk-radius-sm)" },
      transitionTimingFunction: { vk: "var(--vk-ease-out)", "vk-spring": "var(--vk-ease)" }
    }
  },
  plugins: []
};