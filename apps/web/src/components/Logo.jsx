import { Link } from "react-router-dom";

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
      <rect width="40" height="40" rx="12" fill={`url(#${gradId})`} />
      <path fill="#fff" fillOpacity="0.95" d="M11 13h18v11h-7l-4 4v-4h-7z" />
      <text x="20" y="22" textAnchor="middle" fill="#4F46E5" fontSize="9" fontWeight="800" fontFamily="system-ui,sans-serif">IQ</text>
    </svg>
  );
}

export default function Logo({ to = "/", size = "md", light = false, className = "" }) {
  const mark = { sm: "h-7 w-7", md: "h-9 w-9", lg: "h-11 w-11" }[size] || "h-9 w-9";
  const text = { sm: "text-base", md: "text-lg", lg: "text-xl" }[size] || "text-lg";
  const inner = (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <LogoMark className={mark} />
      <span className={`${text} font-extrabold tracking-tight ${light ? "text-white" : "text-ink"}`}>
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
