import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        "neon-pink": "#FF2D78",
        "neon-yellow": "#FFE600",
        "dark-bg": "#080808",
        "dark-surface": "#111111",
        "dark-card": "#1A1A1A",
      },
      fontFamily: {
        sans: ["var(--font-pretendard)", "system-ui", "sans-serif"],
      },
      keyframes: {
        "bounce-brain": {
          "0%, 100%": { transform: "translateY(0) rotate(-5deg) scale(1)" },
          "25%": { transform: "translateY(-20px) rotate(5deg) scale(1.1)" },
          "50%": { transform: "translateY(-10px) rotate(-8deg) scale(0.95)" },
          "75%": { transform: "translateY(-25px) rotate(3deg) scale(1.15)" },
        },
        "glitch": {
          "0%, 100%": { transform: "translate(0)" },
          "20%": { transform: "translate(-2px, 2px)" },
          "40%": { transform: "translate(2px, -2px)" },
          "60%": { transform: "translate(-1px, -1px)" },
          "80%": { transform: "translate(1px, 2px)" },
        },
        "pulse-glow": {
          "0%, 100%": { boxShadow: "0 0 20px #FF2D78, 0 0 40px #FF2D78" },
          "50%": { boxShadow: "0 0 40px #FF2D78, 0 0 80px #FF2D78, 0 0 120px #FF2D7844" },
        },
        "scanline": {
          "0%": { transform: "translateY(-100%)" },
          "100%": { transform: "translateY(100vh)" },
        },
        "number-count": {
          "0%": { opacity: "0", transform: "scale(0.5)" },
          "100%": { opacity: "1", transform: "scale(1)" },
        },
        "shake": {
          "0%, 100%": { transform: "rotate(0deg)" },
          "25%": { transform: "rotate(-3deg)" },
          "75%": { transform: "rotate(3deg)" },
        },
        "flicker": {
          "0%, 19%, 21%, 23%, 25%, 54%, 56%, 100%": { opacity: "1" },
          "20%, 24%, 55%": { opacity: "0.4" },
        },
        "progress-fill": {
          "0%": { width: "0%" },
          "100%": { width: "var(--progress-width)" },
        },
        "float": {
          "0%, 100%": { transform: "translateY(0px)" },
          "50%": { transform: "translateY(-8px)" },
        },
        "spin-slow": {
          "0%": { transform: "rotate(0deg)" },
          "100%": { transform: "rotate(360deg)" },
        },
      },
      animation: {
        "bounce-brain": "bounce-brain 0.6s ease-in-out infinite",
        "glitch": "glitch 0.3s ease infinite",
        "pulse-glow": "pulse-glow 2s ease-in-out infinite",
        "scanline": "scanline 3s linear infinite",
        "number-count": "number-count 0.5s ease-out forwards",
        "shake": "shake 0.5s ease-in-out infinite",
        "flicker": "flicker 3s linear infinite",
        "float": "float 3s ease-in-out infinite",
        "spin-slow": "spin-slow 8s linear infinite",
      },
    },
  },
  plugins: [],
};

export default config;
