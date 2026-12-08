import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        serif: ['"Gloock"', '"DM Serif Display"', "Georgia", "serif"],
        // the typeface of the books themselves: spines and the year-wrapped cards
        book: ['"Cormorant Garamond"', "Garamond", "Georgia", "serif"],
        sans: ['"Libre Franklin"', "system-ui", "sans-serif"],
        mono: ['"JetBrains Mono"', "ui-monospace", "monospace"],
      },
      colors: {
        wall: "rgb(var(--wall) / <alpha-value>)",
        "wall-deep": "rgb(var(--wall-deep) / <alpha-value>)",
        paper: "rgb(var(--paper) / <alpha-value>)",
        ink: "rgb(var(--ink) / <alpha-value>)",
        "ink-soft": "rgb(var(--ink-soft) / <alpha-value>)",
        line: "rgb(var(--line) / <alpha-value>)",
        accent: "rgb(var(--accent) / <alpha-value>)",
        "accent-ink": "rgb(var(--accent-ink) / <alpha-value>)",
        danger: "rgb(var(--danger) / <alpha-value>)",
        brand: {
          ivory: "rgb(var(--ivory) / <alpha-value>)",
          parchment: "rgb(var(--parchment) / <alpha-value>)",
          forest: "rgb(var(--forest) / <alpha-value>)",
          "forest-deep": "rgb(var(--forest-deep) / <alpha-value>)",
          sage: "rgb(var(--sage) / <alpha-value>)",
          "sage-soft": "rgb(var(--sage-soft) / <alpha-value>)",
          walnut: "rgb(var(--walnut) / <alpha-value>)",
          gold: "rgb(var(--gold) / <alpha-value>)",
          "gold-ink": "rgb(var(--gold-ink) / <alpha-value>)",
          rose: "rgb(var(--rose) / <alpha-value>)",
          charcoal: "rgb(var(--charcoal) / <alpha-value>)",
        },
        chart: {
          1: "rgb(var(--chart-1) / <alpha-value>)",
          2: "rgb(var(--chart-2) / <alpha-value>)",
          3: "rgb(var(--chart-3) / <alpha-value>)",
          4: "rgb(var(--chart-4) / <alpha-value>)",
        },
      },
      keyframes: {
        "drop-in": {
          "0%": { transform: "translateY(-60px) rotate(-6deg)", opacity: "0" },
          "60%": { transform: "translateY(6px) rotate(1deg)", opacity: "1" },
          "100%": { transform: "translateY(0) rotate(0)", opacity: "1" },
        },
        "sheet-up": { from: { transform: "translateY(100%)" }, to: { transform: "translateY(0)" } },
        "panel-in": { from: { transform: "translateX(100%)" }, to: { transform: "translateX(0)" } },
        "fade-in": { from: { opacity: "0" }, to: { opacity: "1" } },
        "book-open": {
          from: { opacity: "0", transform: "translate(-50%, -48%) perspective(1200px) rotateX(8deg) scale(0.94)" },
          to: { opacity: "1", transform: "translate(-50%, -50%) perspective(1200px) rotateX(0) scale(1)" },
        },
      },
      animation: {
        "drop-in": "drop-in 700ms cubic-bezier(.2,.9,.3,1.2) both",
        "sheet-up": "sheet-up 260ms cubic-bezier(.2,.8,.2,1) both",
        "panel-in": "panel-in 260ms cubic-bezier(.2,.8,.2,1) both",
        "fade-in": "fade-in 200ms ease-out both",
        "book-open": "book-open 320ms cubic-bezier(.2,.8,.2,1) both",
      },
    },
  },
  plugins: [],
};

export default config;
