/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        ocean: "#0EA5E9",
        "ocean-light": "#E0F2FE",
        "ocean-deep": "#0284C7",
        emerald: "#10B981",
        "emerald-light": "#D1FAE5",
        amber: "#F59E0B",
        "amber-light": "#FEF3C7",
        coral: "#F97316",
        "coral-light": "#FFEDD5",
        violet: "#8B5CF6",
        "violet-light": "#EDE9FE",
        "violet-deep": "#6D28D9",
        ink: "#0F172A",
        charcoal: "#1E293B",
        slate: "#475569",
        mist: "#94A3B8",
        stone: "#F1F5F9",
        border: "#E2E8F0",
        surface: "#FFFFFF",
        "surface-muted": "#F8FAFC",
      },
      fontFamily: {
        sans: ["Plus Jakarta Sans", "system-ui", "sans-serif"],
        mono: ["JetBrains Mono", "ui-monospace", "monospace"],
      },
      backgroundImage: {
        "brand-gradient": "linear-gradient(135deg, #38BDF8 0%, #6366F1 55%, #C084FC 100%)",
        "page-gradient": "radial-gradient(ellipse at top, #E0F2FE 0%, #F8FAFC 45%, #FFFFFF 100%)",
      },
      boxShadow: {
        brand: "0 10px 40px -12px rgba(14, 165, 233, 0.45)",
        card: "0 4px 24px -4px rgba(15, 23, 42, 0.08)",
      },
    },
  },
  plugins: [],
};