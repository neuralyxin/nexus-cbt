import type { Config } from "tailwindcss";

// Colors resolve to CSS variables defined in globals.css so a theme change is one file.
// Font sizes are replaced (not extended): the design system allows only these five
// sizes plus `display`, which is reserved for the streak number.
const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    fontSize: {
      xs: ["12px", { lineHeight: "1.6" }],
      sm: ["14px", { lineHeight: "1.6" }],
      base: ["16px", { lineHeight: "1.6" }],
      xl: ["20px", { lineHeight: "1.4" }],
      "3xl": ["32px", { lineHeight: "1.2" }],
      display: ["clamp(56px, 8vw, 64px)", { lineHeight: "1" }],
    },
    fontWeight: {
      normal: "400",
      medium: "500",
      semibold: "600",
    },
    extend: {
      colors: {
        bg: "var(--bg)",
        surface: "var(--surface)",
        "surface-raised": "var(--surface-raised)",
        "surface-hover": "var(--surface-hover)",
        border: "var(--border)",
        "border-strong": "var(--border-strong)",
        primary: "var(--text-primary)",
        secondary: "var(--text-secondary)",
        muted: "var(--text-muted)",
        brand: "var(--brand)",
        "brand-hover": "var(--brand-hover)",
        physics: "var(--physics)",
        chemistry: "var(--chemistry)",
        maths: "var(--maths)",
        biology: "var(--biology)",
        correct: "var(--correct)",
        incorrect: "var(--incorrect)",
        skipped: "var(--skipped)",
        review: "var(--review)",
        warn: "var(--warn)",
      },
      fontFamily: {
        sans: ["Inter", "Noto Sans Devanagari", "Nirmala UI", "Devanagari Sangam MN", "system-ui", "sans-serif"],
      },
      maxWidth: { content: "1280px" },
      transitionDuration: { DEFAULT: "150ms" },
      transitionTimingFunction: { DEFAULT: "ease-out" },
    },
  },
};

export default config;
