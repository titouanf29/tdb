import type { Config } from "tailwindcss";

/* Les couleurs viennent de styles/capten.css et de globals.css. Les écrans neufs écrivent directement var(--cap-…) ;
   les noms ci-dessous servent aux pages légales et à l'administration, écrites avec eux. */
const fonce = (texte: string, plein: string) => ({ 200: texte, 300: texte, 400: texte, 500: plein, 600: plein, 700: texte });

const config: Config = {
  content: ["./src/components/**/*.{ts,tsx}", "./src/app/**/*.{ts,tsx}", "./src/lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        background: "hsl(var(--background) / <alpha-value>)",
        foreground: "hsl(var(--foreground) / <alpha-value>)",
        card: { DEFAULT: "hsl(var(--card) / <alpha-value>)", foreground: "hsl(var(--card-foreground) / <alpha-value>)" },
        primary: { DEFAULT: "hsl(var(--primary) / <alpha-value>)", foreground: "hsl(var(--primary-foreground) / <alpha-value>)" },
        secondary: { DEFAULT: "hsl(var(--secondary) / <alpha-value>)", foreground: "hsl(var(--secondary-foreground) / <alpha-value>)" },
        muted: { DEFAULT: "hsl(var(--muted) / <alpha-value>)", foreground: "hsl(var(--muted-foreground) / <alpha-value>)" },
        accent: { DEFAULT: "hsl(var(--accent) / <alpha-value>)", foreground: "hsl(var(--accent-foreground) / <alpha-value>)" },
        border: "hsl(var(--border) / <alpha-value>)",
        ring: "hsl(var(--ring) / <alpha-value>)",
        profit: "#0B6B47",
        loss: "#B4233A",
        warning: "#7A4A00",
        neon: { blue: "#135860", cyan: "#135860", purple: "#7A3E9D", green: "#0B6B47", gold: "#7A4A00" },
        // Des teintes claires, faites pour un fond noir : la même couleur, lisible sur une carte blanche.
        yellow: fonce("#7A4A00", "#C98A3A"),
        amber: fonce("#7A4A00", "#C98A3A"),
        orange: fonce("#A83612", "#FF6B45"),
        green: fonce("#0B6B47", "#1C8A5E"),
        emerald: fonce("#0B6B47", "#1C8A5E"),
        red: fonce("#B4233A", "#D1435A"),
        blue: fonce("#2D46C9", "#3B52C1"),
        cyan: fonce("#135860", "#11686E"),
        purple: fonce("#7A3E9D", "#9456B8"),
      },
      fontFamily: {
        sans: ["var(--font-texte)", "Avenir Next", "Segoe UI", "system-ui", "sans-serif"],
        display: ["var(--font-titre)", "Avenir Next", "Segoe UI", "system-ui", "sans-serif"],
        mono: ["ui-monospace", "SF Mono", "Menlo", "Consolas", "monospace"],
      },
      borderRadius: { sm: "8px", DEFAULT: "10px", md: "12px", lg: "14px", xl: "18px", "2xl": "22px", "3xl": "30px" },
    },
  },
  plugins: [],
};

export default config;
