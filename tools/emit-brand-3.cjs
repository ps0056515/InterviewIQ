const fs = require("fs");
const path = require("path");
const root = path.join(__dirname, "..");
const p = path.join(root, "apps/web/src");
const w = (rel, c) => {
  const fp = path.join(p, rel);
  fs.writeFileSync(fp, c, "utf8");
  console.log("wrote", rel);
};

w("pages/Login.jsx", `import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api, setToken } from "../api.js";
import { useAuth } from "../authContext.jsx";
import AuthLayout from "../components/AuthLayout.jsx";

export default function Login() {
  const nav = useNavigate();
  const { setUser } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);

  async function ssoLogin(provider) {
    setErr("");
    setLoading(true);
    try {
      const data = await api("/api/v1/auth/sso/login", {
        method: "POST",
        body: { provider, email: email || "sso@example.com", name: "SSO User" },
      });
      setToken(data.token);
      setUser(data.user);
      nav(data.user.role === "recruiter" || data.user.role === "admin" ? "/recruiter/pipeline" : "/app/dashboard");
    } catch (ex) {
      setErr(ex.message || "SSO failed");
    } finally {
      setLoading(false);
    }
  }

  async function submit(e) {
    e.preventDefault();
    setErr("");
    setLoading(true);
    try {
      const data = await api("/api/v1/auth/login", { method: "POST", body: { email, password } });
      setToken(data.token);
      setUser(data.user);
      nav(data.user.role === "recruiter" || data.user.role === "admin" ? "/recruiter/pipeline" : "/app/dashboard");
    } catch (ex) {
      if (ex.status === 401) setErr("Invalid email or password.");
      else if (ex.status === 500 || ex.status === 502) setErr("Service unavailable. Ensure the API is running.");
      else setErr(ex.data?.detail || ex.message || "Login failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayout title="Welcome back" subtitle="Sign in to your interviewIQ workspace">
      <form className="space-y-4" onSubmit={submit}>
        <div>
          <label className="label-field">Email</label>
          <input className="input-field" value={email} onChange={(e) => setEmail(e.target.value)} type="email" autoComplete="email" required />
        </div>
        <motion.div>
          <label className="label-field">Password</label>
          <input className="input-field" value={password} onChange={(e) => setPassword(e.target.value)} type="password" autoComplete="current-password" required />
        </motion.div>
        {err && <p className="rounded-lg bg-coral-light px-3 py-2 text-sm text-coral">{err}</p>}
        <button type="submit" className="btn-primary w-full" disabled={loading}>
          {loading ? "Signing in…" : "Sign in"}
        </button>
      </form>
      <div className="mt-6 space-y-2 border-t border-border pt-6">
        <p className="text-center text-xs font-medium uppercase tracking-wide text-mist">Or continue with</p>
        <button type="button" className="btn-secondary w-full" disabled={loading} onClick={() => ssoLogin("google")}>
          Google
        </button>
        <button type="button" className="btn-secondary w-full" disabled={loading} onClick={() => ssoLogin("okta")}>
          Okta SSO
        </button>
      </motion.div>
      <p className="mt-6 text-center text-sm text-slate">
        No account?{" "}
        <Link className="font-semibold text-ocean hover:text-ocean-deep" to="/register">
          Create one
        </Link>
      </p>
    </AuthLayout>
  );
}
`.replace(/<\/?motion\.div/g, (m) => m.replace("motion.", "")));

w("pages/Register.jsx", `import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api, setToken } from "../api.js";
import { useAuth } from "../authContext.jsx";
import AuthLayout from "../components/AuthLayout.jsx";

export default function Register() {
  const nav = useNavigate();
  const { setUser } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("candidate");
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setErr("");
    setLoading(true);
    try {
      const data = await api("/api/v1/auth/register", {
        method: "POST",
        body: { name, email, password, role },
      });
      setToken(data.token);
      setUser(data.user);
      nav(data.user.role === "recruiter" ? "/recruiter/pipeline" : "/app/dashboard");
    } catch (ex) {
      setErr(ex.message || "Register failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayout title="Create your account" subtitle="Start practicing or hiring in minutes">
      <form className="space-y-4" onSubmit={submit}>
        <div>
          <label className="label-field">Full name</label>
          <input className="input-field" value={name} onChange={(e) => setName(e.target.value)} required />
        </div>
        <div>
          <label className="label-field">Email</label>
          <input className="input-field" value={email} onChange={(e) => setEmail(e.target.value)} type="email" required />
        </div>
        <div>
          <label className="label-field">Password</label>
          <input className="input-field" value={password} onChange={(e) => setPassword(e.target.value)} type="password" required />
        </div>
        <div>
          <label className="label-field">I am a</label>
          <select className="input-field" value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="candidate">Candidate</option>
            <option value="recruiter">Recruiter</option>
          </select>
        </div>
        {err && <p className="rounded-lg bg-coral-light px-3 py-2 text-sm text-coral">{err}</p>}
        <button type="submit" className="btn-primary w-full" disabled={loading}>
          {loading ? "Creating…" : "Create account"}
        </button>
      </form>
      <p className="mt-6 text-center text-sm text-slate">
        Already have an account?{" "}
        <Link className="font-semibold text-ocean hover:text-ocean-deep" to="/login">
          Sign in
        </Link>
      </p>
    </AuthLayout>
  );
}
`);

w("App.jsx", fs.readFileSync(path.join(p, "App.jsx"), "utf8")
  .replace('import QuestionLibrary from "./pages/recruiter/QuestionLibrary.jsx";', 'import QuestionLibrary from "./pages/recruiter/QuestionLibrary.jsx";\nimport Logo from "./components/Logo.jsx";')
  .replace(/function NavBar\(\) \{[\s\S]*?^}/m, `function NavBar() {
  const { user } = useAuth();
  const nav = useNavigate();
  const candidateLinks = [
    { to: "/app/setup", label: "New interview" },
    { to: "/app/dashboard", label: "Dashboard" },
    { to: "/app/pricing", label: "Plans" },
    { to: "/app/ide", label: "IDE" },
    { to: "/app/assessments", label: "Assessments" },
  ];
  const recruiterLinks = [
    { to: "/recruiter/pipeline", label: "Pipeline" },
    { to: "/recruiter/org", label: "Enterprise" },
    { to: "/recruiter/library", label: "Questions" },
    { to: "/recruiter/jobs", label: "Jobs" },
  ];
  const links = user?.role === "candidate" ? candidateLinks : (user?.role === "recruiter" || user?.role === "admin") ? recruiterLinks : [];
  return (
    <header className="sticky top-0 z-40 border-b border-border/80 bg-white/90 shadow-sm backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        <Logo to={user?.role === "recruiter" || user?.role === "admin" ? "/recruiter/pipeline" : "/app/dashboard"} />
        <nav className="flex flex-wrap items-center gap-1">
          {links.map((l) => (
            <Link key={l.to} className="nav-link" to={l.to}>
              {l.label}
            </Link>
          ))}
          {user && (
            <button
              type="button"
              className="btn-secondary ml-2"
              onClick={() => {
                setToken("");
                nav("/login");
              }}
            >
              Sign out
            </button>
          )}
        </nav>
      </div>
    </header>
  );
}`)
  .replace('if (!user) return <motion.div className="p-8 text-mist">Loading…</motion.div>;', 'if (!user) return <div className="flex items-center justify-center p-12 text-mist">Loading…</motion.div>;')
  .replace(/<\/?motion\.div/g, (m) => m.replace("motion.", ""))
  .replace("<div className=\"min-h-screen bg-stone\">", "<div className=\"page-shell\">")
  .replace('if (token && !user) return <div className="flex min-h-screen items-center justify-center text-slate">Loading…</div>;', 'if (token && !user) return <motion.div className="flex min-h-screen items-center justify-center text-slate">Loading…</motion.div>;')
  .replace(/<\/?motion\.motion\.div/g, (m) => m.replace("motion.", ""))
  .replace(/<\/?motion\.div/g, (m) => m.replace("motion.", ""))
  .replace("<main className=\"mx-auto max-w-6xl px-4 py-6\">", "<main className=\"mx-auto max-w-6xl px-4 py-8\">")
);

console.log("emit-brand-3 done");