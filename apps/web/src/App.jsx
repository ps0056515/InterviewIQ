import { Routes, Route, Navigate, Link, useNavigate } from "react-router-dom";
import { useEffect, useMemo, useState } from "react";
import { getToken, setToken, api } from "./api.js";
import { AuthCtx, useAuth } from "./authContext.jsx";
import Login from "./pages/Login.jsx";
import Register from "./pages/Register.jsx";
import SetupWizard from "./pages/candidate/SetupWizard.jsx";
import LiveSession from "./pages/candidate/LiveSession.jsx";
import Debrief from "./pages/candidate/Debrief.jsx";
import Dashboard from "./pages/candidate/Dashboard.jsx";
import Pipeline from "./pages/recruiter/Pipeline.jsx";
import JobConfig from "./pages/recruiter/JobConfig.jsx";
import CandidateDetail from "./pages/recruiter/CandidateDetail.jsx";
import ProductSpec from "./pages/ProductSpec.jsx";
import Pricing from "./pages/Pricing.jsx";
import IdeCopilot from "./pages/candidate/IdeCopilot.jsx";
import BehavioralCoach from "./pages/candidate/BehavioralCoach.jsx";
import Assessments from "./pages/candidate/Assessments.jsx";
import OrgSettings from "./pages/recruiter/OrgSettings.jsx";
import QuestionLibrary from "./pages/recruiter/QuestionLibrary.jsx";
import Logo from "./components/Logo.jsx";

function useMe() {
  const [user, setUser] = useState(null);
  const token = getToken();
  useEffect(() => {
    if (!token) {
      setUser(null);
      return;
    }
    api("/api/v1/me")
      .then((d) => setUser(d.user))
      .catch(() => setUser(null));
  }, [token]);
  return { user, setUser };
}

function Protected({ children, roles }) {
  const { user } = useAuth();
  const token = getToken();
  if (!token) return <Navigate to="/login" replace />;
  if (!user) return <div className="p-8 text-mist">Loading…</div>;
  if (roles && !roles.includes(user.role)) return <Navigate to="/app/dashboard" replace />;
  return children;
}

function NavBar() {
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
}

function HomeGate() {
  const { user } = useAuth();
  const token = getToken();
  if (token && !user) return <div className="flex min-h-screen items-center justify-center text-slate">Loading…</div>;
  if (!token) return <Navigate to="/login" replace />;
  if (user?.role === "recruiter" || user?.role === "admin") return <Navigate to="/recruiter/pipeline" replace />;
  return <Navigate to="/app/dashboard" replace />;
}

export default function App() {
  const { user, setUser } = useMe();
  const value = useMemo(() => ({ user, setUser }), [user, setUser]);

  return (
    <AuthCtx.Provider value={value}>
      <div className="page-shell">
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route
            path="/app/*"
            element={
              <Protected roles={["candidate", "admin"]}>
                <NavBar />
                <main className="mx-auto max-w-6xl px-4 py-8">
                  <Routes>
                    <Route path="setup" element={<SetupWizard />} />
                    <Route path="session/:id" element={<LiveSession />} />
                    <Route path="debrief/:id" element={<Debrief />} />
                    <Route path="dashboard" element={<Dashboard />} />
                    <Route path="spec" element={<ProductSpec />} />
                    <Route path="pricing" element={<Pricing />} />
                    <Route path="ide" element={<IdeCopilot />} />
                    <Route path="assessments" element={<Assessments />} />
                    <Route path="behavioral/:id" element={<BehavioralCoach />} />
                    <Route path="*" element={<Navigate to="/app/dashboard" replace />} />
                  </Routes>
                </main>
              </Protected>
            }
          />
          <Route
            path="/recruiter/*"
            element={
              <Protected roles={["recruiter", "admin"]}>
                <NavBar />
                <main className="mx-auto max-w-6xl px-4 py-6">
                  <Routes>
                    <Route path="pipeline" element={<Pipeline />} />
                    <Route path="jobs" element={<JobConfig />} />
                    <Route path="candidate/:id" element={<CandidateDetail />} />
                    <Route path="spec" element={<ProductSpec />} />
                    <Route path="org" element={<OrgSettings />} />
                    <Route path="library" element={<QuestionLibrary />} />
                    <Route path="*" element={<Navigate to="/recruiter/pipeline" replace />} />
                  </Routes>
                </main>
              </Protected>
            }
          />
          <Route path="/" element={<HomeGate />} />
        </Routes>
      </div>
    </AuthCtx.Provider>
  );
}
