import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api.js";
import { PERF_STATS, RECRUITER_FEATURES } from "../../lib/productSpecContent.js";

const STAGES = ["applied", "ai_screen", "technical", "final", "offer"];

export default function Pipeline() {
  const [items, setItems] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [jobId, setJobId] = useState("");

  useEffect(() => {
    api("/api/v1/recruiter/jobs").then((d) => {
      setJobs(d.jobs || []);
      if (d.jobs?.[0]) setJobId(d.jobs[0].id);
    });
  }, []);

  useEffect(() => {
    const q = jobId ? `?job_id=${encodeURIComponent(jobId)}` : "";
    api(`/api/v1/recruiter/pipeline${q}`).then((d) => setItems(d.items || []));
  }, [jobId]);

  const columns = useMemo(() => {
    const m = {};
    for (const s of STAGES) m[s] = [];
    for (const it of items) {
      const st = STAGES.includes(it.stage) ? it.stage : "applied";
      m[st].push(it);
    }
    return m;
  }, [items]);

  const metrics = useMemo(() => {
    const total = items.length;
    const avg = total ? Math.round(items.reduce((a, b) => a + (b.ai_score || 0), 0) / total) : 0;
    return { total, avg };
  }, [items]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-ink">Pipeline</h1>
          <p className="text-sm text-slate">Kanban by stage</p>
        </div>
        <div>
          <label className="text-xs font-bold text-ink">Job</label>
          <select
            className="ml-2 rounded border border-border px-2 py-1 text-sm"
            value={jobId}
            onChange={(e) => setJobId(e.target.value)}
            disabled={jobs.length === 0}
          >
            {jobs.length === 0 && <option value="">Create a job first</option>}
            {jobs.map((j) => (
              <option key={j.id} value={j.id}>
                {j.title} — {j.company}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {PERF_STATS.map((p) => (
          <div key={p.label} className="rounded-lg border border-violet-light bg-violet-light p-3 text-center">
            <p className="text-2xl font-bold text-violet-deep">{p.value}</p>
            <p className="text-xs font-bold text-ink">{p.label}</p>
            <p className="text-[10px] text-mist">{p.sub}</p>
          </div>
        ))}
      </div>
      <div className="grid gap-3 md:grid-cols-5 text-xs">
        <div className="rounded border border-border bg-white p-2">
          <p className="text-mist">Total</p>
          <p className="text-lg font-bold text-ink">{metrics.total}</p>
        </div>
        <div className="rounded border border-border bg-white p-2">
          <p className="text-mist">Avg score</p>
          <p className="text-lg font-bold text-ocean">{metrics.avg}</p>
        </div>
        <div className="rounded border border-border bg-white p-2 md:col-span-3 flex items-center justify-end">
          <Link className="rounded bg-ocean px-3 py-2 font-bold text-white" to="/recruiter/jobs">
            Manage jobs
          </Link>
        </div>
      </div>
      <details className="rounded-lg border border-border bg-white p-4 text-xs">
        <summary className="cursor-pointer font-bold text-ocean">Recruiter feature matrix (10)</summary>
        <table className="mt-3 w-full text-left">
          <tbody>
            {RECRUITER_FEATURES.map(([feat, detail]) => (
              <tr key={feat} className="border-b border-stone">
                <td className="py-2 pr-2 font-bold text-ink">{feat}</td>
                <td className="py-2 text-slate">{detail}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
      <div className="grid gap-3 md:grid-cols-5 items-start">
        {STAGES.map((st) => (
          <div key={st} className="rounded-lg border border-border bg-stone p-2 min-h-[200px]">
            <p className="text-[10px] font-bold uppercase text-mist">{st.replace("_", " ")}</p>
            <div className="mt-2 space-y-2">
              {columns[st].map((c) => (
                <Link
                  key={c.id}
                  to={`/recruiter/candidate/${c.id}`}
                  className="block rounded border border-border bg-white p-2 hover:border-ocean"
                >
                  <p className="text-sm font-bold text-ink">{c.name}</p>
                  <p className="text-[10px] text-mist">{c.email}</p>
                  {c.ai_score != null && <p className="text-xs font-bold text-emerald">AI {c.ai_score}</p>}
                  <div className="mt-1 flex flex-wrap gap-1">
                    {(c.skills || []).slice(0, 3).map((s) => (
                      <span key={s} className="rounded bg-ocean-light px-1 text-[9px] font-bold text-ocean-deep">
                        {s}
                      </span>
                    ))}
                  </div>
                </Link>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
