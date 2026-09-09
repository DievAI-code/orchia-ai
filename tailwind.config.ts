import type { Config } from "tailwindcss";
import tailwindcssAnimate from "tailwindcss-animate";

export default {
  darkMode: ["class"],
  content: [
    "./pages/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./app/**/*.{ts,tsx}",
    "./src/**/*.{ts,tsx}",
  ],
  prefix: "",
  theme: {
    container: {
      center: true,
      padding: "2rem",
      screens: {
        "2xl": "1400px",
      },
    },
    extend: {
      colors: {
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        orchia: {
          turquoise: "#21D4C4",
          "soft-aqua": "#8CEFE4",
          pink: "#F59BC8",
          "soft-pink": "#F8D6E7",
          lilac: "#B9A7F7",
          purple: "#8B7CF6",
          violet: "#34245C",
          bg: "#FCFAFF",
          card: "#FFFFFF",
          surface: "rgba(255, 255, 255, 0.85)",
        },
      },
      borderRadius: {
        "3xl": "1.75rem",
        "2xl": "1.25rem",
        xl: "1rem",
        lg: "0.75rem",
        md: "0.5rem",
        sm: "0.25rem",
      },
      backgroundImage: {
        "orchia-gradient": "linear-gradient(135deg, #21D4C4 0%, #F59BC8 50%, #B9A7F7 100%)",
        "orchia-gradient-hover": "linear-gradient(135deg, #1cc0b1 0%, #eb84b7 50%, #a792f5 100%)",
        "orchia-soft": "linear-gradient(135deg, rgba(33,212,196,0.12) 0%, rgba(245,155,200,0.12) 50%, rgba(185,167,247,0.12) 100%)",
        "orchia-hero": "radial-gradient(circle at 10% 20%, rgba(140,239,228,0.25) 0%, rgba(248,214,231,0.3) 50%, rgba(185,167,247,0.2) 100%)",
      },
      boxShadow: {
        orchia: "0 10px 30px -10px rgba(139, 124, 246, 0.15)",
        "orchia-glow": "0 0 25px rgba(33, 212, 196, 0.35)",
        "orchia-card": "0 4px 20px -2px rgba(52, 36, 92, 0.05), 0 2px 6px -1px rgba(52, 36, 92, 0.03)",
      },
    },
  },
  plugins: [tailwindcssAnimate],
} satisfies Config;