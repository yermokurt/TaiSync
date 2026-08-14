import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        // TaiSync Brand Palette — Taiwan-inspired teal
        primary: {
          DEFAULT: "hsl(196, 62%, 38%)",
          50: "hsl(196, 80%, 96%)",
          100: "hsl(196, 74%, 90%)",
          200: "hsl(196, 68%, 78%)",
          300: "hsl(196, 64%, 64%)",
          400: "hsl(196, 62%, 50%)",
          500: "hsl(196, 62%, 38%)",
          600: "hsl(196, 62%, 30%)",
          700: "hsl(196, 62%, 24%)",
          800: "hsl(196, 62%, 18%)",
          900: "hsl(196, 62%, 12%)",
          foreground: "hsl(0, 0%, 100%)",
        },
        accent: {
          DEFAULT: "hsl(35, 85%, 58%)",
          foreground: "hsl(0, 0%, 100%)",
        },
        // Semantic colors via CSS variables
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        // Category colors
        category: {
          food: "hsl(15, 85%, 58%)",
          attraction: "hsl(196, 62%, 38%)",
          shopping: "hsl(280, 65%, 58%)",
          night_market: "hsl(45, 90%, 52%)",
          cafe: "hsl(30, 70%, 48%)",
          hotel: "hsl(220, 55%, 50%)",
          convenience_store: "hsl(145, 55%, 45%)",
          other: "hsl(220, 15%, 60%)",
        },
      },
      fontFamily: {
        sans: ["ui-sans-serif", "-apple-system", "BlinkMacSystemFont", "Segoe UI", "system-ui", "sans-serif"],
      },
      borderRadius: {
        "2xl": "1rem",
        "3xl": "1.5rem",
        "4xl": "2rem",
      },
      boxShadow: {
        soft: "0 2px 12px 0 rgba(0,0,0,0.06)",
        card: "0 1px 3px rgba(0,0,0,0.06), 0 4px 16px rgba(0,0,0,0.06)",
        "card-hover": "0 4px 20px rgba(0,0,0,0.10), 0 1px 4px rgba(0,0,0,0.06)",
        glass: "0 8px 32px rgba(0,0,0,0.08), inset 0 1px 0 rgba(255,255,255,0.6)",
        "bottom-nav": "0 -1px 0 rgba(0,0,0,0.06), 0 -4px 24px rgba(0,0,0,0.05)",
        fab: "0 4px 20px rgba(0,0,0,0.20)",
        "fab-hover": "0 8px 32px rgba(0,0,0,0.24)",
      },
      backgroundImage: {
        "gradient-primary": "linear-gradient(135deg, hsl(196, 62%, 38%), hsl(196, 62%, 28%))",
        "gradient-accent": "linear-gradient(135deg, hsl(35, 85%, 58%), hsl(20, 85%, 52%))",
        "gradient-taiwan":
          "linear-gradient(135deg, hsl(196, 62%, 38%) 0%, hsl(220, 55%, 50%) 100%)",
        "gradient-glass":
          "linear-gradient(135deg, rgba(255,255,255,0.7) 0%, rgba(255,255,255,0.4) 100%)",
      },
      animation: {
        "fade-in": "fadeIn 0.3s ease-out",
        "slide-up": "slideUp 0.4s cubic-bezier(0.32,0.72,0,1)",
        "slide-down": "slideDown 0.4s cubic-bezier(0.32,0.72,0,1)",
        "scale-in": "scaleIn 0.2s ease-out",
        "bounce-soft": "bounceSoft 0.6s ease-out",
        "pulse-soft": "pulseSoft 2s ease-in-out infinite",
        shimmer: "shimmer 1.5s ease-in-out infinite",
      },
      keyframes: {
        fadeIn: {
          "0%": { opacity: "0" },
          "100%": { opacity: "1" },
        },
        slideUp: {
          "0%": { transform: "translateY(100%)", opacity: "0" },
          "100%": { transform: "translateY(0)", opacity: "1" },
        },
        slideDown: {
          "0%": { transform: "translateY(-20px)", opacity: "0" },
          "100%": { transform: "translateY(0)", opacity: "1" },
        },
        scaleIn: {
          "0%": { transform: "scale(0.9)", opacity: "0" },
          "100%": { transform: "scale(1)", opacity: "1" },
        },
        bounceSoft: {
          "0%, 100%": { transform: "translateY(0)" },
          "50%": { transform: "translateY(-6px)" },
        },
        pulseSoft: {
          "0%, 100%": { opacity: "1" },
          "50%": { opacity: "0.6" },
        },
        shimmer: {
          "0%": { backgroundPosition: "-200% 0" },
          "100%": { backgroundPosition: "200% 0" },
        },
      },
      spacing: {
        "safe-bottom": "env(safe-area-inset-bottom)",
        "safe-top": "env(safe-area-inset-top)",
        "nav-height": "4.5rem",
        "topbar-height": "3.5rem",
      },
      screens: {
        xs: "390px",
      },
    },
  },
  plugins: [],
};

export default config;
