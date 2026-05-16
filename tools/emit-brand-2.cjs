const fs = require("fs");
const path = require("path");
const root = path.join(__dirname, "..");
const web = path.join(root, "apps/web");
const webSrc = path.join(web, "src");
const w = (p, c) => { fs.writeFileSync(p, c, "utf8"); console.log("wrote", path.relative(root, p)); };

w(path.join(web, "tailwind.config.js"), `/** @type {import('tailwindcss').Config} */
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
        sans: ["\"Plus Jakarta Sans\"", "system-ui", "sans-serif"],
        mono: ["\"JetBrains Mono\"", "ui-monospace", "monospace"],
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
`);

w(path.join(webSrc, "index.css"), `@import url("https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500&display=swap");

@tailwind base;
@tailwind components;
@tailwind utilities;

:root {
  color-scheme: light;
  --iq-brand: #0ea5e9;
  --iq-ink: #0f172a;
}

@layer base {
  html {
    @apply antialiased;
  }
  body {
    @apply font-sans text-ink bg-surface-muted;
  }
}

@layer components {
  .btn-primary {
    @apply rounded-xl bg-gradient-to-r from-sky-500 to-indigo-500 px-4 py-2.5 text-sm font-semibold text-white shadow-brand transition hover:from-sky-600 hover:to-indigo-600 active:scale-[0.98];
  }
  .btn-secondary {
    @apply rounded-xl border border-border bg-white px-4 py-2.5 text-sm font-semibold text-charcoal shadow-sm transition hover:border-sky-300 hover:bg-sky-50;
  }
  .btn-ghost {
    @apply rounded-lg px-3 py-1.5 text-sm font-medium text-ocean transition hover:bg-ocean-light;
  }
  .card {
    @apply rounded-2xl border border-border/80 bg-surface shadow-card;
  }
  .input-field {
    @apply mt-1.5 w-full rounded-xl border border-border bg-white px-4 py-2.5 text-sm text-ink outline-none transition placeholder:text-mist focus:border-sky-400 focus:ring-2 focus:ring-sky-400/25;
  }
  .label-field {
    @apply text-xs font-semibold uppercase tracking-wide text-slate;
  }
  .nav-link {
    @apply rounded-lg px-2.5 py-1.5 text-sm font-medium text-slate transition hover:bg-sky-50 hover:text-ocean-deep;
  }
  .page-shell {
    @apply min-h-screen bg-page-gradient;
  }
}
`);

w(path.join(web, "index.html"), `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="description" content="interviewIQ — AI interview prep, live copilot, assessments, and recruiter intelligence." />
    <meta name="theme-color" content="#0EA5E9" />
    <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
    <link rel="manifest" href="/manifest.json" />
    <title>interviewIQ</title>
  </head>
  <body>
    <div id="root"></motion.div>
    <script type="module" src="/src/main.jsx"></script>
  </body>
</html>
`.replace("</motion.div>", "</motion.div>").replace("<div id=\"root\"></motion.div>", "<motion.div id=\"root\"></motion.div>").replace("<motion.div id=\"root\"></motion.div>", "<div id=\"root\"></div>"));

w(path.join(webSrc, "main.jsx"), `import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App.jsx";
import ErrorBoundary from "./components/ErrorBoundary.jsx";
import "./index.css";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <ErrorBoundary>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </ErrorBoundary>
  </React.StrictMode>
);
`);

w(path.join(webSrc, "api.js"), `const BASE = import.meta.env.VITE_API_BASE || "";

export function getToken() {
  return localStorage.getItem("iq_token");
}

export function setToken(t) {
  if (t) localStorage.setItem("iq_token", t);
  else localStorage.removeItem("iq_token");
}

export async function api(path, opts = {}) {
  const headers = { ...(opts.headers || {}) };
  if (opts.body && !headers["Content-Type"]) headers["Content-Type"] = "application/json";
  const token = getToken();
  if (token) headers.Authorization = \`Bearer \${token}\`;
  const r = await fetch(\`\${BASE}\${path}\`, {
    ...opts,
    headers,
    body: opts.body && typeof opts.body === "object" ? JSON.stringify(opts.body) : opts.body,
  });
  const text = await r.text();
  let data;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }
  if (!r.ok) {
    const err = new Error(data?.error || data?.detail || r.statusText);
    err.status = r.status;
    err.data = data;
    throw err;
  }
  return data;
}

export async function apiUpload(path, formData) {
  const headers = {};
  const token = getToken();
  if (token) headers.Authorization = \`Bearer \${token}\`;
  const r = await fetch(\`\${BASE}\${path}\`, { method: "POST", headers, body: formData });
  const text = await r.text();
  let data;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }
  if (!r.ok) {
    const err = new Error(data?.error || r.statusText);
    err.status = r.status;
    err.data = data;
    throw err;
  }
  return data;
}

export function wsUrl(path) {
  const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
  const host = window.location.host;
  return \`\${proto}//\${host}\${path}\`;
}
`);

w(path.join(web, "vite.config.js"), `import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const api = process.env.VITE_DEV_API_PROXY || "http://127.0.0.1:8787";

export default defineConfig(({ mode }) => ({
  plugins: [react()],
  build: {
    sourcemap: mode !== "production",
    minify: "esbuild",
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ["react", "react-dom", "react-router-dom"],
        },
      },
    },
  },
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      "/api": { target: api, changeOrigin: true },
      "/ws": { target: api, ws: true, changeOrigin: true },
    },
  },
}));
`);

console.log("emit-brand-2 done");