import { useEffect, useState } from "react";
import { api } from "../../api.js";

export default function JobConfig() {
  const [jobs, setJobs] = useState([]);
  const [title, setTitle] = useState("Senior Engineer");
  const [company, setCompany] = useState("Contoso");

  async function refresh() {
    const d = await api("/api/v1/recruiter/jobs");
    setJobs(d.jobs || []);
  }

  useEffect(() => {
    refresh();
  }, []);

  async function createJob() {
    await api("/api/v1/recruiter/jobs", { method: "POST", body: { title, company, weights: { coding: 0.4, behavioural: 0.3 } } });
    await refresh();
  }

  async function addCandidate(jobId) {
    const name = window.prompt("Candidate name?");
    if (!name) return;
    const email = window.prompt("Email?") || "";
    const session_id = window.prompt("Optional: link existing interview session id") || "";
    await api("/api/v1/recruiter/pipeline", {
      method: "POST",
      body: { job_id: jobId, name, email, skills: ["python", "aws"], session_id: session_id || undefined },
    });
    alert("Candidate added to Applied stage");
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-ink">Job configuration</h1>
      <div className="rounded-lg border border-border bg-white p-4 space-y-3 max-w-lg">
        <div>
          <label className="text-xs font-bold">Title</label>
          <input className="mt-1 w-full rounded border border-border px-2 py-1 text-sm" value={title} onChange={(e) => setTitle(e.target.value)} />
        </div>
        <div>
          <label className="text-xs font-bold">Company</label>
          <input className="mt-1 w-full rounded border border-border px-2 py-1 text-sm" value={company} onChange={(e) => setCompany(e.target.value)} />
        </div>
        <button type="button" className="rounded bg-ocean px-3 py-2 text-sm font-bold text-white" onClick={createJob}>
          Create job
        </button>
      </div>
      <div className="rounded-lg border border-border bg-white">
        <table className="w-full text-sm">
          <thead className="bg-ink text-white text-xs">
            <tr>
              <th className="px-3 py-2 text-left">Title</th>
              <th className="px-3 py-2 text-left">Company</th>
              <th className="px-3 py-2 text-left"> </th>
            </tr>
          </thead>
          <tbody>
            {jobs.map((j) => (
              <tr key={j.id} className="border-t border-border">
                <td className="px-3 py-2">{j.title}</td>
                <td className="px-3 py-2">{j.company}</td>
                <td className="px-3 py-2">
                  <button type="button" className="text-ocean text-xs font-bold" onClick={() => addCandidate(j.id)}>
                    Add candidate
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
