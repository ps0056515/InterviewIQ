import Logo from "./Logo.jsx";

export default function AuthLayout({ title, subtitle, children }) {
  return (
    <div className="flex min-h-screen">
      <aside className="relative hidden w-1/2 overflow-hidden bg-gradient-to-br from-sky-400 via-indigo-500 to-violet-500 lg:flex lg:flex-col lg:justify-between lg:p-12">
        <Logo to="/" light size="lg" />
        <div>
          <p className="text-sm font-semibold uppercase tracking-widest text-sky-100">Interview intelligence</p>
          <h2 className="mt-3 max-w-md text-4xl font-extrabold leading-tight text-white">
            Practice smarter. Hire with confidence.
          </h2>
          <p className="mt-4 max-w-sm text-base text-sky-50/90">
            Live copilot, behavioral coaching, proctored assessments, and recruiter-grade debriefs — in one bright workspace.
          </p>
        </div>
        <p className="text-xs text-sky-100/80">Trusted by candidates and recruiting teams</p>
      </aside>
      <div className="flex flex-1 flex-col items-center justify-center bg-surface-muted px-4 py-10">
        <div className="mb-8 lg:hidden">
          <Logo to="/" size="lg" />
        </div>
        <div className="card w-full max-w-md p-8">
          <h1 className="text-center text-2xl font-extrabold text-ink">{title}</h1>
          {subtitle && <p className="mt-2 text-center text-sm text-slate">{subtitle}</p>}
          <div className="mt-6">{children}</div>
        </div>
      </div>
    </div>
  );
}
