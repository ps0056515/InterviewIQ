import { useState } from "react";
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
