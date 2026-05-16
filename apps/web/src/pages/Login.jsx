import { useState } from "react";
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
        <div>
          <label className="label-field">Password</label>
          <input className="input-field" value={password} onChange={(e) => setPassword(e.target.value)} type="password" autoComplete="current-password" required />
        </div>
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
      </div>
      <p className="mt-6 text-center text-sm text-slate">
        No account?{" "}
        <Link className="font-semibold text-ocean hover:text-ocean-deep" to="/register">
          Create one
        </Link>
      </p>
    </AuthLayout>
  );
}
