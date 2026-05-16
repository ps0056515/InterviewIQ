const fs = require("fs");
const path = require("path");
const root = path.join(__dirname, "..");
const webSrc = path.join(root, "apps/web/src");
const webPub = path.join(root, "apps/web/public");
const w = (p, c) => {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, c, "utf8");
  console.log("wrote", path.relative(root, p));
};

w(path.join(webPub, "favicon.svg"), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#38BDF8"/><stop offset="50%" stop-color="#6366F1"/><stop offset="100%" stop-color="#C084FC"/></linearGradient></defs><rect width="32" height="32" rx="9" fill="url(#g)"/><path fill="#fff" d="M9 11h14v9h-6l-3 3v-3H9z"/><text x="16" y="18" text-anchor="middle" fill="#4F46E5" font-size="7" font-weight="800" font-family="system-ui,sans-serif">IQ</text></svg>');

w(path.join(webPub, "manifest.json"), JSON.stringify({ name: "interviewIQ", short_name: "interviewIQ", description: "AI interview prep and recruiter intelligence", start_url: "/", display: "standalone", background_color: "#F0F9FF", theme_color: "#0EA5E9", icons: [{ src: "/favicon.svg", sizes: "any", type: "image/svg+xml" }] }, null, 2));

w(path.join(webPub, "robots.txt"), "User-agent: *\nAllow: /\n");

w(path.join(webSrc, "components/Logo.jsx"), `import { Link } from "react-router-dom";

const gradId = "iqLogoGrad";

export function LogoMark({ className = "h-9 w-9" }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="55%" stopColor="#6366F1" />
          <stop offset="100%" stopColor="#C084FC" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="12" fill={\`url(#\${gradId})\`} />
      <path fill="#fff" fillOpacity="0.95" d="M11 13h18v11h-7l-4 4v-4h-7z" />
      <text x="20" y="22" textAnchor="middle" fill="#4F46E5" fontSize="9" fontWeight="800" fontFamily="system-ui,sans-serif">IQ</text>
    </svg>
  );
}

export default function Logo({ to = "/", size = "md", light = false, className = "" }) {
  const mark = { sm: "h-7 w-7", md: "h-9 w-9", lg: "h-11 w-11" }[size] || "h-9 w-9";
  const text = { sm: "text-base", md: "text-lg", lg: "text-xl" }[size] || "text-lg";
  const inner = (
    <span className={\`inline-flex items-center gap-2.5 \${className}\`}>
      <LogoMark className={mark} />
      <span className={\`\${text} font-extrabold tracking-tight \${light ? "text-white" : "text-ink"}\`}>
        interview<span className={light ? "text-sky-200" : "bg-gradient-to-r from-sky-500 to-indigo-500 bg-clip-text text-transparent"}>IQ</span>
      </span>
    </span>
  );
  if (!to) return inner;
  return (
    <Link to={to} className="inline-flex rounded-lg outline-none ring-sky-400 focus-visible:ring-2">
      {inner}
    </Link>
  );
}
`);

w(path.join(webSrc, "components/ErrorBoundary.jsx"), `import { Component } from "react";
import Logo from "./Logo.jsx";

export default class ErrorBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <motion.div className="flex min-h-screen flex-col items-center justify-center bg-surface-muted px-4">
        <Logo to={null} />
        <h1 className="mt-6 text-xl font-bold text-ink">Something went wrong</h1>
        <p className="mt-2 max-w-md text-center text-sm text-slate">{this.state.error.message}</p>
        <button type="button" className="btn-primary mt-6" onClick={() => window.location.reload()}>
          Reload app
        </button>
      </motion.div>
    );
  }
}
`.replace(/<\/?motion\.div/g, (m) => m.replace("motion.", "")));

w(path.join(webSrc, "components/AuthLayout.jsx"), `import Logo from "./Logo.jsx";

export default function AuthLayout({ title, subtitle, children }) {
  return (
    <motion.div className="flex min-h-screen">
      <aside className="relative hidden w-1/2 overflow-hidden bg-gradient-to-br from-sky-400 via-indigo-500 to-violet-500 lg:flex lg:flex-col lg:justify-between lg:p-12">
        <Logo to="/" light size="lg" />
        <motion.div>
          <p className="text-sm font-semibold uppercase tracking-widest text-sky-100">Interview intelligence</p>
          <h2 className="mt-3 max-w-md text-4xl font-extrabold leading-tight text-white">
            Practice smarter. Hire with confidence.
          </h2>
          <p className="mt-4 max-w-sm text-base text-sky-50/90">
            Live copilot, behavioral coaching, proctored assessments, and recruiter-grade debriefs — in one bright workspace.
          </p>
        </motion.div>
        <p className="text-xs text-sky-100/80">Trusted by candidates and recruiting teams</p>
      </aside>
      <motion.div className="flex flex-1 flex-col items-center justify-center bg-surface-muted px-4 py-10">
        <motion.div className="mb-8 lg:hidden">
          <Logo to="/" size="lg" />
        </motion.div>
        <motion.div className="card w-full max-w-md p-8">
          <h1 className="text-center text-2xl font-extrabold text-ink">{title}</h1>
          {subtitle && <p className="mt-2 text-center text-sm text-slate">{subtitle}</p>}
          <motion.div className="mt-6">{children}</motion.div>
        </motion.div>
      </motion.div>
    </motion.div>
  );
}
`.replace(/<\/?motion\.div/g, (m) => m.replace("motion.", "")));

console.log("emit-brand done");